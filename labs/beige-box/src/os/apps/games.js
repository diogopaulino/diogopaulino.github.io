/** Campo minado e Paciência. */
import { blob, clamp, line, makeCanvas, path, rect, rgrad, rrect, SERIF, store, text, vgrad } from '../gfx.js?v=1';
import { digit } from './lhamp.js?v=1';

/* ==================== Campo minado ==================== */

const LEVELS = [['Iniciante', 9, 9, 10, 28], ['Intermediário', 16, 16, 40, 24], ['Especialista', 30, 16, 99, 23]];
const NUM = ['', '#0000f0', '#008000', '#e00000', '#000080', '#800000', '#008080', '#000', '#777'];

const bevel = (c, x, y, w, h, b, up = true) => {
    path(c, `M${x} ${y + h}V${y}H${x + w}L${x + w - b} ${y + b}H${x + b}V${y + h - b}Z`, up ? '#fff' : '#8a8a86');
    path(c, `M${x + w} ${y}V${y + h}H${x}L${x + b} ${y + h - b}H${x + w - b}V${y + b}Z`, up ? '#8a8a86' : '#fff');
};
const lcd = (c, x, y, n) => {
    rect(c, x, y, 49, 28, '#160000');
    const s = n < 0 ? `-${String(Math.min(99, -n)).padStart(2, '0')}` : String(Math.min(999, n)).padStart(3, '0');
    [...s].forEach((ch, i) => (ch === '-' ? rect(c, x + 4 + i * 15.5, y + 13, 9, 2.4, '#ff2a1a') : digit(c, ch, x + 2.5 + i * 15.5, y + 3, '#ff2a1a', '#3a0804')));
};
function face(c, x, y, mood) {
    blob(c, x, y, 9.5, 9.5, rgrad(c, x - 3, y - 4, 15, '#fffbc0', '#ffe23a', '#e0a400'), '#6b4c00', 1.1);
    const k = '#2a1c00';
    if (mood === 'dead') {
        path(c, `M${x - 5} ${y - 5}l3.4 3.4m0 -3.4l-3.4 3.4M${x + 1.6} ${y - 5}l3.4 3.4m0 -3.4l-3.4 3.4`, null, k, 1.4);
        path(c, `M${x - 4} ${y + 5.4}Q${x} ${y + 1.4} ${x + 4} ${y + 5.4}`, null, k, 1.5);
    } else if (mood === 'win') {
        path(c, `M${x - 7} ${y - 3.6}H${x + 7}V${y - 1}Q${x + 3.6} ${y + 2} ${x + 0.8} ${y - 1.8}H${x - 0.8}Q${x - 3.6} ${y + 2} ${x - 7} ${y - 1}Z`, k);
        path(c, `M${x - 4.6} ${y + 3.4}Q${x} ${y + 7} ${x + 4.6} ${y + 3.4}`, null, k, 1.4);
    } else {
        blob(c, x - 3.1, y - 2.6, 1.3, 1.8, k);
        blob(c, x + 3.1, y - 2.6, 1.3, 1.8, k);
        if (mood === 'o') blob(c, x, y + 4, 2, 2.3, k);
        else path(c, `M${x - 4.8} ${y + 2.4}Q${x} ${y + 7.4} ${x + 4.8} ${y + 2.4}`, null, k, 1.5);
    }
}
function mine(c, x, y, s) {
    const r = s * 0.27;
    c.save();
    c.translate(x + s / 2, y + s / 2);
    path(c, `M0 ${-r * 1.55}V${r * 1.55}M${-r * 1.55} 0H${r * 1.55}M${-r * 1.1} ${-r * 1.1}L${r * 1.1} ${r * 1.1}M${r * 1.1} ${-r * 1.1}L${-r * 1.1} ${r * 1.1}`, null, '#1a1a1a', 1.8);
    blob(c, 0, 0, r, r, rgrad(c, -r * 0.4, -r * 0.4, r * 1.6, '#8a8a8a', '#222', '#000'));
    c.restore();
}
function flag(c, x, y, s) {
    c.save();
    c.translate(x, y);
    c.scale(s / 24, s / 24);
    path(c, 'M6 20H18V18H14V16H10V18H6Z', '#1a1a1a');
    rect(c, 11.3, 5, 1.8, 12, '#1a1a1a');
    path(c, 'M12.6 4.4L4.8 8.4L12.6 12.4Z', '#f02a1a', '#8a0f05', 0.8);
    c.restore();
}

/**
 * Regras: abre tudo que não é mina. O número diz quantas minas há nas 8 vizinhas; casa zero
 * abre a vizinhança em cadeia. As minas só são sorteadas depois do 1º clique, longe dele.
 * Clique duplo em número com bandeiras suficientes abre o resto em volta.
 */
export function openMines(os) {
    return os.single('mines', () => {
        const S = { lv: clamp(store.get('mines-lv', 0), 0, 2), flag: false };
        const best = store.get('mines-best', [999, 999, 999]);
        let cols, rows, bombs, cs, g, st, t, left;
        const PAD = 12;
        const TOP = 58;
        const reset = () => {
            [, cols, rows, bombs, cs] = LEVELS[S.lv];
            g = Array.from({ length: cols * rows }, () => ({ m: false, n: 0, o: false, f: 0 }));
            st = 'new';
            t = 0;
            left = cols * rows - bombs;
            S.press = null;
            if (win) {
                win.w = cols * cs + PAD * 2 + 8;
                win.h = rows * cs + TOP + 41 + 21 + 29 + 4;
                win.x = clamp(win.x, 0, 1024 - win.w);
                win.y = clamp(win.y, 0, 738 - win.h);
                win.dirty = os.wm.scene = true;
            }
        };
        const around = (i) => {
            const x = i % cols;
            const y = (i / cols) | 0;
            const l = [];
            for (let b = -1; b < 2; b++) for (let a = -1; a < 2; a++) if ((a || b) && x + a >= 0 && x + a < cols && y + b >= 0 && y + b < rows) l.push(i + b * cols + a);
            return l;
        };
        const plant = (i) => {
            const safe = new Set([i, ...around(i)]);
            const free = g.map((_, k) => k).filter((k) => !safe.has(k));
            for (let n = 0; n < bombs; n++) g[free.splice((Math.random() * free.length) | 0, 1)[0]].m = true;
            g.forEach((k, j) => { k.n = around(j).filter((a) => g[a].m).length; });
            st = 'play';
        };
        const open = (i) => {
            if (st === 'new') plant(i);
            const todo = [i];
            while (todo.length) {
                const k = todo.pop();
                const q = g[k];
                if (q.o || q.f === 1) continue;
                q.o = true;
                if (q.m) {
                    q.boom = true;
                    st = 'dead';
                    os.sound('bomb');
                    win.shakeT = 0.3;
                    return;
                }
                left--;
                if (!q.n) todo.push(...around(k));
            }
            if (!left) {
                st = 'win';
                os.sound('win');
                g.forEach((q) => { if (q.m) q.f = 1; });
                const s = Math.floor(t) + 1;
                if (s < best[S.lv]) {
                    best[S.lv] = s;
                    store.set('mines-best', best);
                    os.alert({ title: 'Campo minado', text: `Recorde no nível ${LEVELS[S.lv][0]}: ${s} segundos!\nO Thiagão vai dizer que você usou macete.`, icon: 'mines', owner: win });
                }
            }
        };
        const chord = (i) => {
            if (st !== 'play' || !g[i].o || !g[i].n) return;
            const a = around(i);
            if (a.filter((k) => g[k].f === 1).length !== g[i].n) return;
            for (const k of a) if (!g[k].o && g[k].f !== 1 && st === 'play') open(k);
        };
        const mark = (i) => {
            if (st === 'dead' || st === 'win' || g[i].o) return;
            g[i].f = (g[i].f + 1) % 3;
            os.sound('click');
        };
        const at = (e) => {
            const x = Math.floor(e.x / cs);
            const y = Math.floor(e.y / cs);
            return x >= 0 && y >= 0 && x < cols && y < rows ? y * cols + x : -1;
        };
        let win = null;
        reset();
        win = os.wm.open({
            title: 'Campo minado', icon: 'mines', cw: cols * cs + PAD * 2, ch: rows * cs + TOP + 41, x: 210, y: 90,
            menu: () => [
                { label: 'Jogo', items: [{ label: 'Novo', key: 'F2', action: reset }, { sep: true }, ...LEVELS.map(([n], i) => ({ label: n, checked: S.lv === i, action: () => { S.lv = i; store.set('mines-lv', i); reset(); } })), { sep: true }, { label: 'Melhores tempos…', action: () => os.alert({ title: 'Melhores tempos', text: LEVELS.map(([n], i) => `${n}: ${best[i] === 999 ? 'ninguém ainda' : `${best[i]} s`}`).join('\n'), icon: 'mines', owner: win }) }, { sep: true }, { label: 'Sair', action: () => win.close() }] },
                { label: 'Ajuda', items: [{ label: 'Como jogar', action: () => os.alert({ title: 'Campo minado', text: 'O número diz quantas minas existem em volta.\nBotão direito (ou o botão da bandeira) marca uma mina.\nClique duplo num número já resolvido abre os vizinhos.', icon: 'help', owner: win }) }] }
            ],
            tick(dt) {
                if (st !== 'play') return;
                const a = Math.floor(t);
                t += dt;
                if (Math.floor(t) !== a) win.dirty = true;
            },
            key(ev) {
                if (ev.key === 'F2') reset();
                else if (ev.key.toLowerCase() === 'f') S.flag = !S.flag;
                else return false;
                return true;
            },
            paint(ui, w, h) {
                const c = ui.c;
                rect(c, 0, 0, w, h, '#c3c3bf');
                bevel(c, 0, 0, w, h, 3);
                bevel(c, PAD - 3, 9, w - PAD * 2 + 6, 40, 2, false);
                lcd(c, PAD + 3, 15, bombs - g.filter((q) => q.f === 1).length);
                lcd(c, w - PAD - 52, 15, Math.floor(t));
                const fx = w / 2 - 15;
                const hd = ui.held('face');
                rect(c, fx, 14, 30, 30, '#c3c3bf', '#777');
                bevel(c, fx + 1, 15, 28, 28, 2, !hd);
                face(c, fx + 15 + (hd ? 1 : 0), 29 + (hd ? 1 : 0), st === 'dead' ? 'dead' : st === 'win' ? 'win' : S.press != null ? 'o' : '');
                ui.hot('face', fx, 14, 30, 30, { click: reset, tip: 'Novo jogo (F2)' });
                const gx = PAD;
                const gy = TOP;
                bevel(c, gx - 3, gy - 3, cols * cs + 6, rows * cs + 6, 3, false);
                g.forEach((q, i) => {
                    const x = gx + (i % cols) * cs;
                    const y = gy + ((i / cols) | 0) * cs;
                    const show = st === 'dead' && q.m && q.f !== 1;
                    if (q.o || show) {
                        rect(c, x, y, cs, cs, q.boom ? '#f0301a' : '#c3c3bf');
                        line(c, x, y, x + cs, y, '#93938e');
                        line(c, x, y, x, y + cs, '#93938e');
                        if (q.m) mine(c, x, y, cs);
                        else if (q.n) text(c, String(q.n), x + cs / 2 + 0.5, y + cs / 2 + 1, { size: cs * 0.62, bold: true, mid: true, align: 'center', color: NUM[q.n] });
                    } else {
                        rect(c, x, y, cs, cs, '#c3c3bf');
                        if (S.press === i && !q.f) {
                            line(c, x, y, x + cs, y, '#93938e');
                            line(c, x, y, x, y + cs, '#93938e');
                        } else bevel(c, x, y, cs, cs, 2.6);
                        if (q.f === 1) {
                            if (st === 'dead' && !q.m) {
                                mine(c, x, y, cs);
                                path(c, `M${x + 4} ${y + 4}L${x + cs - 4} ${y + cs - 4}M${x + cs - 4} ${y + 4}L${x + 4} ${y + cs - 4}`, null, '#e01a0a', 2);
                            } else flag(c, x, y, cs);
                        } else if (q.f === 2) text(c, '?', x + cs / 2, y + cs / 2 + 1, { size: cs * 0.6, bold: true, mid: true, align: 'center' });
                    }
                });
                const live = () => st === 'new' || st === 'play';
                ui.hot('grid', gx, gy, cols * cs, rows * cs, {
                    down: (e) => { S.press = live() && !S.flag ? at(e) : null; },
                    drag: (e) => { if (S.press != null) S.press = at(e); },
                    up: (e) => {
                        const i = at(e);
                        S.press = null;
                        if (e.button || i < 0 || !live()) return;
                        if (S.flag && !g[i].o) mark(i);
                        else if (!g[i].o && g[i].f !== 1) {
                            os.sound('click');
                            open(i);
                        }
                    },
                    dbl: (e) => chord(at(e)),
                    menu: (e) => at(e) >= 0 && mark(at(e))
                });
                const by = h - 33;
                rrect(c, PAD, by, 116, 26, 2, S.flag ? '#ffe9a8' : '#d3d3ce', S.flag ? '#b06a00' : '#77776f');
                bevel(c, PAD + 1, by + 1, 114, 24, 1.6, !S.flag);
                flag(c, PAD + 5, by + 2, 21);
                text(c, S.flag ? 'marcando' : 'marcar (F)', PAD + 30, by + 13, { mid: true, bold: S.flag });
                ui.hot('fl', PAD, by, 116, 26, { click: () => { S.flag = !S.flag; }, tip: 'Alterna entre abrir e marcar' });
                if (w > 300) text(c, LEVELS[S.lv][0], w - PAD, by + 13, { mid: true, align: 'right', color: '#555' });
            }
        });
        return win;
    });
}

/* ==================== Paciência ==================== */

const CW = 76;
const CH = 104;
const RED = '#c8141e';
const SUITS = [
    { s: 'copas', red: true, d: 'M0 9C-10 1 -9 -8 -4.4 -8C-1.6 -8 0 -5.6 0 -4C0 -5.6 1.6 -8 4.4 -8C9 -8 10 1 0 9Z' },
    { s: 'espadas', red: false, d: 'M0 -9C-3 -4 -9 -1 -9 4C-9 7.4 -5 8.4 -1.8 5.4C-1.8 7.6 -2.6 9 -4 10H4C2.6 9 1.8 7.6 1.8 5.4C5 8.4 9 7.4 9 4C9 -1 3 -4 0 -9Z' },
    { s: 'ouros', red: true, d: 'M0 -9.5Q3 -4 7 0Q3 4 0 9.5Q-3 4 -7 0Q-3 -4 0 -9.5Z' },
    { s: 'paus', red: false, d: 'M0 -9A4.4 4.4 0 0 1 3.8 -2.4A4.4 4.4 0 1 1 1.6 4.4Q1.8 8 4 10H-4Q-1.8 8 -1.6 4.4A4.4 4.4 0 1 1 -3.8 -2.4A4.4 4.4 0 0 1 0 -9Z' }
];
const VAL = ['A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K'];
const PIPS = {
    1: [[0, 0, 2.1]], 2: [[0, -1], [0, 1]], 3: [[0, -1], [0, 0], [0, 1]], 4: [[-1, -1], [1, -1], [-1, 1], [1, 1]], 5: [[-1, -1], [1, -1], [0, 0], [-1, 1], [1, 1]],
    6: [[-1, -1], [1, -1], [-1, 0], [1, 0], [-1, 1], [1, 1]], 7: [[-1, -1], [1, -1], [0, -0.5], [-1, 0], [1, 0], [-1, 1], [1, 1]], 8: [[-1, -1], [1, -1], [0, -0.5], [-1, 0], [1, 0], [0, 0.5], [-1, 1], [1, 1]],
    9: [[-1, -1], [1, -1], [-1, -0.34], [1, -0.34], [0, 0], [-1, 0.34], [1, 0.34], [-1, 1], [1, 1]], 10: [[-1, -1], [1, -1], [0, -0.68], [-1, -0.34], [1, -0.34], [-1, 0.34], [1, 0.34], [0, 0.68], [-1, 1], [1, 1]]
};
const bmp = new Map();
const suit = (c, i, x, y, k, inv) => {
    c.save();
    c.translate(x, y);
    c.scale(inv ? -k : k, inv ? -k : k);
    path(c, SUITS[i].d, SUITS[i].red ? RED : '#161616');
    c.restore();
};

/** Meia figura (valete, dama, rei); a carta é a metade espelhada em ponto. */
function court(c, v, s) {
    const red = SUITS[s].red;
    const [A, B, G] = red ? ['#d42a2f', '#2b4fa8', '#f2c230'] : ['#2b4fa8', '#c92a2f', '#f2c230'];
    const skin = '#fbdcbc';
    c.save();
    c.beginPath();
    c.rect(-23, -35, 46, 35);
    c.clip();
    // manto com faixas
    path(c, 'M-23 0V-8Q-15 -15 -7 -15H7Q15 -15 23 -8V0Z', A, '#1a1a1a', 0.7);
    path(c, 'M-6 -15L0 0L6 -15Z', '#fff', '#1a1a1a', 0.6);
    path(c, 'M-23 -4L-9 -14M23 -4L9 -14', null, G, 2.6);
    path(c, 'M-15 0L-8 -10M15 0L8 -10', null, B, 2.6);
    for (let i = 0; i < 3; i++) blob(c, 0, -3 - i * 4, 0.9, 0.9, G, '#7a5a00', 0.4);
    // cabelo e rosto
    if (v === 11) path(c, 'M-9 -13Q-11 -28 0 -29Q11 -28 9 -13Q7 -12 6 -15V-23H-6V-15Q-7 -12 -9 -13Z', G, '#1a1a1a', 0.6);
    if (v === 12) path(c, 'M-10 -9Q-13 -28 0 -29Q13 -28 10 -9Q6 -10 6 -16V-23H-6V-16Q-6 -10 -10 -9Z', '#8a4a18', '#1a1a1a', 0.6);
    if (v === 13) path(c, 'M-8 -12Q-10 -27 0 -28Q10 -27 8 -12Z', '#e8e4da', '#1a1a1a', 0.6);
    blob(c, 0, -19, 6, 7.4, skin, '#1a1a1a', 0.6);
    if (v === 13) path(c, 'M-6 -18Q-6 -8 0 -6Q6 -8 6 -18Q4 -14 0 -15.4Q-4 -14 -6 -18Z', '#e8e4da', '#1a1a1a', 0.6);
    blob(c, -2.4, -20, 0.8, 1, '#111');
    blob(c, 2.4, -20, 0.8, 1, '#111');
    path(c, 'M-4 -22.4Q-2.4 -23.4 -1 -22.4M4 -22.4Q2.4 -23.4 1 -22.4M0 -20V-17.4L1 -17.2', null, '#333', 0.6);
    path(c, v === 12 ? 'M-1.8 -14.8Q0 -13.4 1.8 -14.8Q0 -15.8 -1.8 -14.8Z' : 'M-1.8 -14.8Q0 -13.8 1.8 -14.8', v === 12 ? '#c8141e' : null, '#7a2a20', 0.7);
    // chapéu ou coroa
    if (v === 11) {
        path(c, 'M-9 -24Q-8 -32 2 -31Q10 -31 9 -24Q0 -27 -9 -24Z', B, '#1a1a1a', 0.7);
        path(c, 'M8 -28Q14 -34 12 -24Q10 -25 8 -28Z', '#fff', '#1a1a1a', 0.5);
    } else {
        path(c, v === 13 ? 'M-8 -24L-10 -34L-4 -30L0 -35L4 -30L10 -34L8 -24Q0 -27 -8 -24Z' : 'M-7 -25L-8 -32L-3 -29L0 -33L3 -29L8 -32L7 -25Q0 -28 -7 -25Z', G, '#1a1a1a', 0.7);
        blob(c, 0, -28, 1.2, 1.2, A);
        blob(c, -5, -27, 0.9, 0.9, B);
        blob(c, 5, -27, 0.9, 0.9, B);
    }
    c.restore();
}
function cardBmp(k) {
    if (bmp.has(k)) return bmp.get(k);
    const [cv, c] = makeCanvas(CW, CH);
    rrect(c, 0.5, 0.5, CW - 1, CH - 1, 6, vgrad(c, 0, CH, '#fff', '#f6f4ee'), '#55554f');
    if (k === 'back') {
        rrect(c, 5, 5, CW - 10, CH - 10, 3, rgrad(c, CW / 2, CH * 0.4, 80, '#3f7ae0', '#1a3f9c', '#0c2262'), '#0c2262');
        c.save();
        c.beginPath();
        c.rect(6, 6, CW - 12, CH - 12);
        c.clip();
        for (let i = -CH; i < CW + CH; i += 9) {
            line(c, i, 0, i + CH, CH, 'rgba(255,255,255,.17)');
            line(c, i, 0, i - CH, CH, 'rgba(255,255,255,.17)');
        }
        c.restore();
        blob(c, CW / 2, CH / 2, 17, 17, '#0f2c78', '#a9c6ff', 1.4);
        text(c, 'N', CW / 2, CH / 2 + 1, { size: 21, bold: true, italic: true, fam: SERIF, color: '#ffd65c', align: 'center', mid: true });
    } else {
        const v = (k % 13) + 1;
        const s = (k / 13) | 0;
        const col = SUITS[s].red ? RED : '#161616';
        for (const inv of [0, 1]) {
            c.save();
            if (inv) {
                c.translate(CW, CH);
                c.rotate(Math.PI);
            }
            text(c, VAL[v - 1], v === 10 ? 10 : 9, 4, { size: 14, bold: true, fam: SERIF, color: col, align: 'center' });
            suit(c, s, 9, 25.5, 0.48);
            c.restore();
        }
        if (v <= 10) {
            for (const [x, y, z] of PIPS[v]) suit(c, s, CW / 2 + x * 13, CH / 2 + y * 31, (z || 1) * 0.72, y > 0);
        } else {
            c.save();
            c.translate(CW / 2, CH / 2);
            c.scale(0.95, 1.06);
            rect(c, -23, -36, 46, 72, '#fffdf2', '#3b56a5');
            court(c, v, s);
            c.rotate(Math.PI);
            court(c, v, s);
            c.restore();
            suit(c, s, CW / 2 - 17, CH / 2 - 28, 0.55);
            suit(c, s, CW / 2 + 17, CH / 2 + 28, 0.55, true);
        }
    }
    bmp.set(k, cv);
    return cv;
}

/**
 * Klondike, uma carta por vez. Colunas: ordem decrescente alternando cor; só rei em coluna
 * vazia. Montes: mesmo naipe do ás ao rei.
 * Pontos: +10 no monte, +5 do descarte para coluna, +5 ao virar carta, -15 ao tirar do monte.
 */
export function openCards(os) {
    return os.single('cards', () => {
        let S;
        const W = 7 * (CW + 14) + 14;
        const H = 500;
        const X = (i) => 14 + i * (CW + 14);
        const Y0 = 14;
        const Y1 = Y0 + CH + 22;
        const red = (k) => SUITS[(k / 13) | 0].red;
        const deal = () => {
            const d = Array.from({ length: 52 }, (_, i) => i);
            for (let i = 51; i > 0; i--) {
                const j = (Math.random() * (i + 1)) | 0;
                [d[i], d[j]] = [d[j], d[i]];
            }
            const tab = Array.from({ length: 7 }, (_, i) => d.splice(0, i + 1).map((k, j) => ({ k, up: j === i })));
            S = { stock: d, waste: [], f: [[], [], [], []], tab, score: 0, moves: 0, t: 0, won: false, undo: [], drag: null, fly: null };
            if (win) win.dirty = true;
        };
        const save = () => {
            S.undo.push(JSON.stringify([S.stock, S.waste, S.f, S.tab, S.score]));
            if (S.undo.length > 200) S.undo.shift();
            S.moves++;
        };
        const undo = () => {
            if (!S.undo.length || S.won) return;
            [S.stock, S.waste, S.f, S.tab, S.score] = JSON.parse(S.undo.pop());
            S.score = Math.max(0, S.score - 2);
            win.dirty = true;
        };
        const canF = (k, i) => {
            const p = S.f[i];
            return p.length ? p[p.length - 1] + 1 === k && ((k / 13) | 0) === ((p[0] / 13) | 0) : k % 13 === 0;
        };
        const canT = (k, i) => {
            const p = S.tab[i];
            if (!p.length) return k % 13 === 12;
            const a = p[p.length - 1];
            return a.up && red(a.k) !== red(k) && a.k % 13 === (k % 13) + 1;
        };
        const dy = (col, i) => {
            const n = col.length;
            const up = col.filter((q) => q.up).length;
            const max = H - Y1 - CH - 34;
            const sUp = Math.min(27, Math.max(13, (max - (n - up) * 9) / Math.max(1, up - 1)));
            let y = 0;
            for (let j = 0; j < i; j++) y += col[j].up ? sUp : 9;
            return y;
        };
        const flip = (i) => {
            const p = S.tab[i];
            const a = p[p.length - 1];
            if (a && !a.up) {
                a.up = true;
                S.score += 5;
            }
        };
        const take = (src, n) => {
            if (src === 'w') return S.waste.splice(-1);
            if (src[0] === 'f') {
                S.score = Math.max(0, S.score - 15);
                return S.f[src[1]].splice(-1);
            }
            const out = S.tab[src[1]].splice(-n).map((q) => q.k);
            flip(+src[1]);
            return out;
        };
        const toF = (src, k) => {
            for (let i = 0; i < 4; i++) {
                if (!canF(k, i) || src === `f${i}`) continue;
                save();
                take(src, 1);
                S.f[i].push(k);
                S.score += 10;
                os.sound('click');
                check();
                return true;
            }
            return false;
        };
        const check = () => {
            if (S.f.every((p) => p.length === 13) && !S.won) {
                S.won = true;
                S.score += Math.max(0, Math.round(20000 / Math.max(30, S.t)));
                os.sound('win');
                S.trail = makeCanvas(W, H);
                paintTable(S.trail[1]);
                S.left = Array.from({ length: 52 }, (_, i) => [i % 4, 12 - ((i / 4) | 0)]);
                S.fly = [];
                S.wait = 0.3;
            }
        };
        const draw = () => {
            save();
            if (S.stock.length) S.waste.push(S.stock.pop());
            else {
                S.stock = S.waste.reverse();
                S.waste = [];
            }
            os.sound('click');
        };
        const drop = () => {
            const d = S.drag;
            S.drag = null;
            if (!d || !d.moved) return;
            const px = d.x + d.dx + CW / 2;
            const py = d.y + d.dy;
            const col = clamp(Math.floor((px - 7) / (CW + 14)), 0, 6);
            const k = d.cards[0];
            if (py < Y1 - 30) {
                if (col > 2 && d.cards.length === 1 && canF(k, col - 3) && d.src !== `f${col - 3}`) {
                    save();
                    take(d.src, 1);
                    S.f[col - 3].push(k);
                    S.score += 10;
                    os.sound('click');
                    check();
                }
            } else if (d.src !== `t${col}` && canT(k, col)) {
                save();
                const cards = take(d.src, d.cards.length);
                S.tab[col].push(...cards.map((q) => ({ k: q, up: true })));
                if (d.src === 'w') S.score += 5;
                os.sound('click');
            }
        };
        // no fim, com tudo virado, as cartas sobem sozinhas
        const auto = () => {
            const tops = [['w', S.waste[S.waste.length - 1]], ...S.tab.map((p, i) => [`t${i}`, p[p.length - 1]?.k])];
            for (const [src, k] of tops) if (k != null && toF(src, k)) return true;
            if (S.stock.length || S.waste.length) {
                draw();
                return true;
            }
            return false;
        };
        const slot = (c, x, y, s) => {
            rrect(c, x + 1, y + 1, CW - 2, CH - 2, 6, 'rgba(0,40,0,.22)', 'rgba(255,255,255,.28)', 1.4);
            if (s != null) {
                c.globalAlpha = 0.16;
                text(c, s, x + CW / 2, y + CH / 2, { size: 34, bold: true, fam: SERIF, color: '#fff', align: 'center', mid: true });
                c.globalAlpha = 1;
            }
        };
        const card = (c, k, x, y) => c.drawImage(cardBmp(k), Math.round(x), Math.round(y));
        const paintTable = (c) => {
            rect(c, 0, 0, W, H, rgrad(c, W / 2, H * 0.35, 520, '#1f8a3f', '#12702f', '#0a4a1e'));
            const d = S.drag;
            slot(c, X(0), Y0);
            if (S.stock.length) {
                const n = Math.min(3, Math.ceil(S.stock.length / 9));
                for (let i = 0; i < n; i++) card(c, 'back', X(0) + i * 2, Y0 + i);
            } else path(c, `M${X(0) + 24} ${Y0 + 52}a14 14 0 1 1 5 11m-5 -11l-6 -6m6 6l7 -5`, null, 'rgba(255,255,255,.45)', 3.5);
            const wl = S.waste.length - (d?.src === 'w' ? 1 : 0);
            if (wl > 0) card(c, S.waste[wl - 1], X(1), Y0);
            S.f.forEach((p, i) => {
                slot(c, X(3 + i), Y0, 'A');
                const l = p.length - (d?.src === `f${i}` ? 1 : 0);
                if (l > 0) card(c, p[l - 1], X(3 + i), Y0);
            });
            S.tab.forEach((p, i) => {
                if (!p.length || (d?.src === `t${i}` && d.cards.length === p.length)) slot(c, X(i), Y1, p.length ? null : 'K');
                p.forEach((q, j) => {
                    if (d?.src === `t${i}` && j >= p.length - d.cards.length) return;
                    card(c, q.up ? q.k : 'back', X(i), Y1 + dy(p, j));
                });
            });
        };
        let win = null;
        deal();
        win = os.wm.open({
            title: 'Paciência', icon: 'cards', cw: W, ch: H + 22, x: 150, y: 46,
            menu: () => [
                { label: 'Jogo', items: [{ label: 'Dar as cartas', key: 'F2', action: deal }, { label: 'Desfazer', key: 'Ctrl+Z', disabled: !S.undo.length || S.won, action: undo }, { label: 'Terminar sozinho', disabled: S.won || !S.tab.every((p) => p.every((q) => q.up)), action: () => { S.auto = 0.01; } }, { sep: true }, { label: 'Sair', action: () => win.close() }] },
                { label: 'Ajuda', items: [{ label: 'Regras', action: () => os.alert({ title: 'Paciência', text: 'Monte colunas em ordem decrescente alternando as cores.\nLeve os naipes do ás ao rei para os quatro montes.\nClique duplo manda a carta direto para o monte.', icon: 'help', owner: win }) }] }
            ],
            key(ev) {
                if (ev.key === 'F2') deal();
                else if (ev.ctrl && ev.key.toLowerCase() === 'z') undo();
                else if (ev.ctrl && ev.shift && ev.key === 'F9' && !S.won) win.cheat();
                else if (ev.key === ' ' && !S.won) draw();
                else return false;
                return true;
            },
            // macete Ctrl+Shift+F9: vitória imediata, só para ver a cascata
            cheat() {
                S.f = [0, 1, 2, 3].map((s) => Array.from({ length: 13 }, (_, i) => s * 13 + i));
                S.stock = [];
                S.waste = [];
                S.tab = S.tab.map(() => []);
                check();
            },
            tick(dt) {
                if (!S.won) {
                    const a = Math.floor(S.t);
                    if (S.moves) S.t += dt;
                    if (Math.floor(S.t) !== a) win.dirty = true;
                    if (S.auto > 0 && (S.auto -= dt) <= 0) S.auto = auto() ? 0.09 : 0;
                    if (S.auto) win.dirty = true;
                    return;
                }
                if (!S.fly) return;
                cascade(dt);
                win.dirty = true;
            },
            paint(ui, w, h) {
                const c = ui.c;
                if (S.won) {
                    c.drawImage(S.trail[0], 0, 0);
                    if (!S.fly) {
                        rrect(c, W / 2 - 150, H / 2 - 52, 300, 96, 8, 'rgba(6,40,16,.88)', '#ffd65c', 2);
                        text(c, 'Você ganhou!', W / 2, H / 2 - 38, { size: 22, bold: true, fam: SERIF, color: '#ffd65c', align: 'center' });
                        text(c, `${S.score} pontos em ${Math.floor(S.t)} s. Agora vai estudar.`, W / 2, H / 2 - 6, { color: '#fff', align: 'center' });
                        ui.button('nv', W / 2 - 56, H / 2 + 14, 112, 24, 'Jogar de novo', deal, { def: true });
                    } else ui.hot('skip', 0, 0, W, H, { click: () => { S.fly = null; } });
                } else {
                    paintTable(c);
                    ui.hot('stock', X(0), Y0, CW, CH, { down: draw });
                    const grab = (src, cards, x, y) => ({
                        down: () => { S.drag = { src, cards, x, y, dx: 0, dy: 0, moved: false }; },
                        drag: (e) => {
                            if (!S.drag) return;
                            S.drag.dx = e.dx;
                            S.drag.dy = e.dy;
                            if (Math.hypot(e.dx, e.dy) > 5) S.drag.moved = true;
                        },
                        up: drop,
                        dbl: () => {
                            S.drag = null;
                            if (cards.length === 1) toF(src, cards[0]);
                        }
                    });
                    if (S.waste.length) ui.hot('w', X(1), Y0, CW, CH, grab('w', S.waste.slice(-1), X(1), Y0));
                    S.f.forEach((p, i) => p.length && ui.hot(`f${i}`, X(3 + i), Y0, CW, CH, grab(`f${i}`, p.slice(-1), X(3 + i), Y0)));
                    S.tab.forEach((p, i) => p.forEach((q, j) => {
                        if (!q.up) return;
                        const y = Y1 + dy(p, j);
                        ui.hot(`t${i}-${j}`, X(i), y, CW, CH, grab(`t${i}`, p.slice(j).map((a) => a.k), X(i), y));
                    }));
                    const d = S.drag;
                    if (d) d.cards.forEach((k, j) => {
                        const x = d.x + d.dx;
                        const y = d.y + d.dy + j * 27;
                        if (d.moved) rrect(c, x + 4, y + 5, CW, CH, 6, 'rgba(0,0,0,.22)');
                        card(c, k, x, y);
                    });
                }
                ui.status(0, h - 22, w, 22, [[`Pontos: ${S.score}`, 140], [`Tempo: ${Math.floor(S.t)} s`, 140], ['Clique duplo manda para o monte', 0]]);
            }
        });
        /** Cascata: cada carta sai do monte com vx sorteado, quica no chão com 0,8 de restituição. */
        function cascade(dt) {
            const [, c] = S.trail;
            S.wait -= dt;
            if (S.wait <= 0 && S.left.length) {
                const [f, v] = S.left.shift();
                const k = S.f[f][v];
                const under = v ? S.f[f][v - 1] : null;
                const dir = Math.random() < 0.62 ? -1 : 1;
                S.fly.push({ k, x: X(3 + f), y: Y0, vx: dir * (90 + Math.random() * 230), vy: -Math.random() * 180 });
                if (under != null) card(c, under, X(3 + f), Y0);
                else {
                    rect(c, X(3 + f), Y0, CW, CH, '#1a7f39');
                    slot(c, X(3 + f), Y0, 'A');
                }
                S.wait = 0.24;
            }
            const steps = 2;
            const h = dt / steps;
            for (let n = 0; n < steps; n++) {
                for (const q of S.fly) {
                    q.vy += 1300 * h;
                    q.x += q.vx * h;
                    q.y += q.vy * h;
                    if (q.y > H - CH) {
                        q.y = H - CH;
                        q.vy *= -0.8;
                    }
                    card(c, q.k, q.x, q.y);
                }
            }
            S.fly = S.fly.filter((q) => q.x > -CW && q.x < W);
            if (!S.fly.length && !S.left.length) S.fly = null;
        }
        return win;
    });
}
