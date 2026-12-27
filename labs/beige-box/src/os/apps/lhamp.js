/** Lhamp: tocador de MP3 e CD, com analisador, equalizador, lista e três peles. */
import { blob, clamp, font, grad, hgrad, MONO, mmss, pad2, path, rect, rgrad, rrect, text, vgrad } from '../gfx.js?v=1';
import { icon } from '../icons.js?v=1';
import { TRACKS } from '../../catalog.js?v=1';

/** Letras originais das bandas fictícias. Linha vazia separa estrofes. */
export const LETRAS = {
    verao: ['O portão da escola bateu', 'e o asfalto virou mar', 'tem chinelo na mochila', 'e ninguém pra me ligar', '', 'É verão sem fim', 'até a segunda chegar', 'guarda um pouco de sol pra mim', 'no bolso do seu lugar', '', 'A bicicleta sem freio', 'desceu a rua do bar', 'quem tem medo de janeiro', 'não aprendeu a nadar'],
    pulso: ['Meia-noite, a casa dorme', 'o modem começa a cantar', 'um pulso só, um pulso só', 'até o dia clarear', '', 'Conecta em mim', 'não deixa cair a linha', 'conecta em mim', 'que essa noite é toda minha', '', 'Cinquenta e seis mil razões', 'pra ficar mais um segundo', 'um fio fino de cobre', 'segurando o mundo'],
    garagem: ['Três acordes e um tapete', 'o vizinho vai chamar', 'a bateria é de lata', 'mas é nossa, deixa estar', '', 'Garagem zero quatro', 'abre a porta e deixa entrar', 'quem não sabe a letra grita', 'quem não grita vai pular', '', 'O amplificador chiando', 'parece que vai chover', 'se a luz cair a gente canta', 'até o dia amanhecer'],
    chuva: ['Quando a imagem some', 'eu ligo pra você', 'só pra ouvir o seu chiado', 'junto com o da TV', '', 'Chuva na antena', 'saudade pequena', 'mexe um pouco pra esquerda', 'que você volta pra cena', '', 'Canal três, canal você', 'nada pega direito', 'mas eu fico aqui no escuro', 'com o sinal no peito'],
    fliper: ['Uma ficha, duas vidas', 'três minutos pra sonhar', 'meu nome tem três letras', 'no topo do placar', '', 'Fliperama, fliperama', 'luz azul no meu olhar', 'se a máquina me engana', 'eu volto pra ganhar', '', 'O troco do pão da mãe', 'virou fase do dragão', 'continua? dez, nove, oito', 'bate, coração']
};

/** Estado de reprodução. O som em si é do quarto: aqui só mandamos comandos por hooks.music. */
export class Player {
    constructor(os) {
        this.os = os;
        this.id = null;
        this.playing = false;
        this.pos = 0;
        this.dur = 0;
        this.cd = false;
        this.shuffle = false;
        this.repeat = true;
        this.quiet = 0;
    }

    get list() {
        return this.cd && this.os.disc?.kind === 'audio' ? this.os.disc.tracks.map((id) => TRACKS.find((t) => t.id === id)).filter(Boolean) : TRACKS;
    }

    get track() {
        return TRACKS.find((t) => t.id === this.id) || null;
    }

    _cmd(...a) {
        this.quiet = 0.6; // ignora o estado antigo até o quarto reagir ao comando
        this.os.hooks.music?.(...a);
    }

    play(id, cd = false) {
        if (cd && this.os.disc?.kind !== 'audio') cd = false;
        this.cd = cd;
        const t = TRACKS.find((k) => k.id === id) || this.list[0];
        if (!t) return;
        if (this.id !== t.id) this.pos = 0;
        this.id = t.id;
        this.dur = t.secs;
        this.playing = true;
        if (cd) this.os.cdLed(1);
        else this.os.disk(0.6);
        this._cmd('play', t.id);
    }

    toggle() {
        if (this.playing) this.pause();
        else this.play(this.id || this.list[0]?.id, this.cd);
    }

    pause() {
        if (!this.playing) return;
        this.playing = false;
        this._cmd('pause', this.id);
    }

    stop() {
        if (this.playing || this.pos > 0) this._cmd('stop', this.id);
        this.playing = false;
        this.pos = 0;
    }

    next(d = 1) {
        const l = this.list;
        if (!l.length) return;
        const i = l.findIndex((t) => t.id === this.id);
        const j = this.shuffle && l.length > 1 ? (i + 1 + Math.floor(Math.random() * (l.length - 1))) % l.length : (i + d + l.length) % l.length;
        this.pos = 0;
        this.id = null;
        this.play(l[j].id, this.cd);
    }

    seek(s) {
        this.pos = clamp(s, 0, Math.max(0, this.dur - 0.5));
        this._cmd('seek', this.id, this.pos);
    }

    discGone() {
        if (!this.cd) return;
        this.stop();
        this.cd = false;
        this.id = null;
    }

    tick(dt) {
        const m = this.os.musicState || {};
        this.quiet = Math.max(0, this.quiet - dt);
        if (!this.os.hooks.music) {
            // sem áudio ligado (testes): o relógio anda sozinho
            if (this.playing) this.pos += dt;
        } else if (!this.quiet) {
            if (m.playing && m.track && m.track !== this.id && TRACKS.some((t) => t.id === m.track)) {
                this.id = m.track;
                this.playing = true;
            }
            if (m.track === this.id) {
                this.pos = m.pos || 0;
                if (m.dur) this.dur = m.dur;
                if (this.playing && !m.playing && this.pos < this.dur - 1 && this.pos > 0.2) this.playing = false;
            }
        }
        if (this.playing && this.cd && Math.random() < dt * 2) this.os.cdLed(0.5);
        if (this.playing && this.dur && this.pos >= this.dur - 0.08 && !this.quiet) {
            const l = this.list;
            if (!this.repeat && !this.shuffle && l[l.length - 1]?.id === this.id) this.stop();
            else this.next();
        }
    }

    /** Verso atual: a letra é distribuída por igual entre 8% e 94% da faixa. */
    lyric() {
        const l = (LETRAS[this.id] || []).filter(Boolean);
        const k = (this.pos / (this.dur || 1) - 0.08) / 0.86;
        if (k < 0 || k >= 1 || !l.length) return '♪ ♪ ♪';
        return l[Math.floor(k * l.length)];
    }
}

const SKINS = [
    { n: 'Grafite', body: ['#565d72', '#2c3144', '#1a1d2a'], edge: ['#8d95ad', '#0b0d14'], lcd: '#050805', on: '#27e833', dim: '#0c3a10', txt: '#2cf03a', btn: ['#a9b0c4', '#5a627a', '#3a4058'], ic: '#10131c', bar: ['#ff2b1a', '#ffd21a', '#23d42c'], cap: '#e9d9a0', r: 2, list: ['#000', '#00e010', '#fff', '#0a2f9c'] },
    { n: 'Bolha', body: ['#eaf7ff', '#9fd2f5', '#5fa6dc'], edge: ['#ffffff', '#2f6fa8'], lcd: '#0c2f55', on: '#c9f2ff', dim: '#1f4f80', txt: '#dff7ff', btn: ['#ffffff', '#c5e8fb', '#7fbfe8'], ic: '#0f4a80', bar: ['#ffffff', '#8fe0ff', '#3fa9f0'], cap: '#0f4a80', r: 9, list: ['#0c2f55', '#bfeaff', '#fff', '#2f7fc4'] },
    { n: 'Tribal', body: ['#2b0d08', '#120504', '#050101'], edge: ['#a83a12', '#000'], lcd: '#0c0302', on: '#ff8a1f', dim: '#3a1206', txt: '#ffb04a', btn: ['#e0581a', '#8c2408', '#3f0d03'], ic: '#ffe0a0', bar: ['#fff0a0', '#ff9a1f', '#c41f08'], cap: '#ff9a3a', r: 4, list: ['#0a0201', '#ff9a3a', '#fff2c0', '#8c2408'] }
];
const EQ = { 'Normal': [0, 0, 0, 0, 0, 0, 0, 0, 0, 0], 'Rock': [5, 4, 2, -1, -2, 0, 2, 4, 5, 5], 'Grave no talo': [9, 9, 7, 4, 0, -1, -1, 0, 0, 0], 'Radinho de pilha': [-9, -8, -4, 2, 6, 6, 3, -2, -7, -9], 'Festa junina': [2, 3, 4, 4, 3, 2, 2, 3, 4, 3] };
const BANDS = ['60', '170', '310', '600', '1K', '3K', '6K', '12K', '14K', '16K'];
const MW = 352;
const H_MAIN = 158;
const H_EQ = 128;
const H_PL = 196;

/** Dígito de sete segmentos num quadro 13×22. */
const SEG = ['abcdef', 'bc', 'abged', 'abgcd', 'fgbc', 'afgcd', 'afgedc', 'abc', 'abcdefg', 'abcdfg'];
const SEGP = { a: 'M2 0H11L9 2.4H4Z', b: 'M13 1V10L11 9V3.4Z', c: 'M13 12V21L11 18.6V13Z', d: 'M2 22H11L9 19.6H4Z', e: 'M0 12V21L2 18.6V13Z', f: 'M0 1V10L2 9V3.4Z', g: 'M2 11L4 9.8H9L11 11L9 12.2H4Z' };
export function digit(c, ch, x, y, on, dim) {
    c.save();
    c.translate(x, y);
    for (const s in SEGP) path(c, SEGP[s], ch !== ' ' && SEG[ch]?.includes(s) ? on : dim);
    c.restore();
}

export function openLhamp(os) {
    return os.single('lhamp', () => {
        const P = os.player;
        const S = { skin: 0, eq: true, pl: true, bands: [...EQ.Rock], preset: 'Rock', on: true, vals: new Float32Array(20), peaks: new Float32Array(20), mode: 0, sc: {}, sel: null, mq: 0 };
        const height = () => H_MAIN + (S.eq ? H_EQ : 0) + (S.pl ? H_PL : 0);
        const fit = () => {
            win.h = height();
            win.y = clamp(win.y, 0, 738 - 60);
            win.dirty = os.wm.scene = true;
        };
        const sendEq = () => os.hooks.eq?.(S.on ? S.bands.slice() : new Array(10).fill(0));
        const win = os.wm.open({
            title: 'Lhamp', icon: 'lhamp', frame: false, w: MW, h: height(), x: 640, y: 40,
            onClose: () => P.stop(),
            onDisc: () => { win.dirty = true; },
            tick(dt) {
                win.setTitle(P.track ? `${P.track.artist} - ${P.track.title} - Lhamp` : 'Lhamp');
                S.mq += dt * 28;
                const spec = P.playing ? os.spectrumSource?.() : null;
                let any = P.playing;
                for (let i = 0; i < 20; i++) {
                    let v = 0;
                    if (P.playing) {
                        if (spec?.length) {
                            // bandas em escala quase logarítmica
                            const a = Math.floor((i / 20) ** 2 * spec.length * 0.7);
                            const b = Math.max(a + 1, Math.floor(((i + 1) / 20) ** 2 * spec.length * 0.7));
                            for (let k = a; k < b; k++) v = Math.max(v, spec[k]);
                            v /= 255;
                        } else {
                            const t = os.time;
                            const beat = Math.max(0, 1 - ((t * 2.05) % 1) * 2.4);
                            v = clamp((i < 6 ? beat * (0.95 - i * 0.07) : 0.28 + 0.24 * Math.sin(t * (3 + i * 0.7) + i * 2)) + Math.random() * 0.2 * (1 - i / 34), 0, 1);
                        }
                        if (S.on) v *= 1 + S.bands[i >> 1] * 0.035;
                    }
                    S.vals[i] = v > S.vals[i] ? v : Math.max(0, S.vals[i] - dt * 2.6);
                    S.peaks[i] = Math.max(S.vals[i], S.peaks[i] - dt * 0.55);
                    if (S.peaks[i] > 0.01) any = true;
                }
                if (any && !win.minimized) win.dirty = true;
            },
            key(ev) {
                const k = ev.key.toLowerCase();
                if (k === ' ' || k === 'c' || k === 'x') P.toggle();
                else if (k === 'v') P.stop();
                else if (k === 'b' || k === 'arrowdown') P.next();
                else if (k === 'z' || k === 'arrowup') P.next(-1);
                else if (k === 'arrowright') P.seek(P.pos + 5);
                else if (k === 'arrowleft') P.seek(P.pos - 5);
                else return false;
                return true;
            },
            paint(ui, w) {
                const k = SKINS[S.skin];
                const c = ui.c;
                let y = 0;
                panel(c, k, 0, 0, w, H_MAIN);
                main(ui, k, w);
                y += H_MAIN;
                if (S.eq) {
                    panel(c, k, 0, y, w, H_EQ);
                    eq(ui, k, y, w);
                    y += H_EQ;
                }
                if (S.pl) {
                    panel(c, k, 0, y, w, H_PL);
                    list(ui, k, y, w);
                }
            }
        });

        function panel(c, k, x, y, w, h) {
            rrect(c, x, y, w, h, k.r, grad(c, x, y, x + w * 0.2, y + h, ...k.body), k.edge[1]);
            rrect(c, x + 1, y + 1, w - 2, h - 2, Math.max(0, k.r - 1), null, k.edge[0]);
            if (S.skin === 2) {
                c.save();
                c.globalAlpha = 0.55;
                path(c, `M${x + 6} ${y + h - 4}Q${x + 30} ${y + h - 50} ${x + 10} ${y + h - 86}Q${x + 44} ${y + h - 60} ${x + 38} ${y + h - 24}Q${x + 60} ${y + h - 54} ${x + 52} ${y + h - 76}Q${x + 86} ${y + h - 40} ${x + 64} ${y + h - 4}Z`, vgrad(c, y + h - 86, y + h, 'rgba(255,150,30,.1)', 'rgba(200,50,10,.55)'));
                path(c, `M${x + w - 6} ${y + h - 4}Q${x + w - 30} ${y + h - 50} ${x + w - 10} ${y + h - 86}Q${x + w - 44} ${y + h - 60} ${x + w - 38} ${y + h - 24}Q${x + w - 60} ${y + h - 54} ${x + w - 52} ${y + h - 76}Q${x + w - 86} ${y + h - 40} ${x + w - 64} ${y + h - 4}Z`, vgrad(c, y + h - 86, y + h, 'rgba(255,150,30,.1)', 'rgba(200,50,10,.55)'));
                c.restore();
            }
            if (S.skin === 1) rrect(c, x + 5, y + 3, w - 10, 12, 6, vgrad(c, y + 3, y + 15, 'rgba(255,255,255,.95)', 'rgba(255,255,255,.1)'));
        }
        const cap = (ui, k, y, w, s) => {
            const c = ui.c;
            const tw = 84;
            for (let i = 0; i < 3; i++) {
                rect(c, 26, y + 6 + i * 3, w / 2 - tw / 2 - 30, 1, k.cap);
                rect(c, w / 2 + tw / 2 + 4, y + 6 + i * 3, w / 2 - tw / 2 - 52, 1, k.cap);
            }
            text(c, s, w / 2, y + 9.5, { mid: true, align: 'center', bold: true, size: 11, color: k.cap });
            ui.hot(`cap${y}`, 0, y, w, 18, {
                down: () => { win.grab = [win.x, win.y, 0.5]; },
                drag: (e) => os.wm.dragWin(win, e),
                menu: (e) => skinMenu(e.px, e.py)
            });
        };
        const skinMenu = (x, y) => os.wm.popup(x, y, [
            { label: 'Peles', sub: SKINS.map((s, i) => ({ label: s.n, checked: S.skin === i, action: () => { S.skin = i; win.dirty = true; } })) },
            { label: 'Visualização', sub: [['Analisador', 0], ['Osciloscópio', 1], ['Fogo', 2]].map(([label, i]) => ({ label, checked: S.mode === i, action: () => { S.mode = i; } })) },
            { sep: true },
            { label: 'Sobre a lhama', icon: 'lhamp', action: () => os.alert({ title: 'Lhamp 2.91', text: 'Nenhuma lhama foi incomodada durante o desenvolvimento deste programa.\nEla até gosta de rock.', icon: 'info' }) },
            { label: 'Fechar', action: () => win.close() }
        ]);
        const btn = (ui, k, id, x, y, w, h, draw, fn, on, tip) => {
            const c = ui.c;
            const d = ui.held(id);
            rrect(c, x, y, w, h, Math.min(k.r + 1, h / 2), d ? vgrad(c, y, y + h, k.btn[2], k.btn[1]) : vgrad(c, y, y + h, ...k.btn), k.edge[1]);
            if (!d) rect(c, x + 3, y + 1, w - 6, 1, 'rgba(255,255,255,.45)');
            c.fillStyle = c.strokeStyle = ui.over(id) && !d ? (S.skin === 1 ? '#2f8fe0' : '#fff') : k.ic;
            c.save();
            c.translate(x + w / 2 + (d ? 1 : 0), y + h / 2 + (d ? 1 : 0));
            draw(c);
            c.restore();
            if (on != null) blob(c, x + 7, y + h / 2, 2.4, 2.4, on ? k.on : 'rgba(0,0,0,.45)');
            ui.hot(id, x, y, w, h, { click: fn, tip });
        };

        function main(ui, k, w) {
            const c = ui.c;
            cap(ui, k, 0, w, 'LHAMP');
            icon(c, 'lhamp', 5, 2, 15);
            ui.hot('mn', 0, 0, 24, 18, { click: () => skinMenu(win.x + 4, win.y + 20), tip: 'Menu e peles' });
            [['_', () => os.wm.minimize(win), 'Minimizar'], ['x', () => win.close(), 'Fechar']].forEach(([s, fn, tip], i) => {
                const x = w - 38 + i * 17;
                rrect(c, x, 3, 14, 13, 2, vgrad(c, 3, 16, ...k.btn), k.edge[1]);
                c.strokeStyle = k.ic;
                c.lineWidth = 1.6;
                c.beginPath();
                if (i) {
                    c.moveTo(x + 4, 6.5);
                    c.lineTo(x + 10, 12.5);
                    c.moveTo(x + 10, 6.5);
                    c.lineTo(x + 4, 12.5);
                } else {
                    c.moveTo(x + 4, 12.5);
                    c.lineTo(x + 10, 12.5);
                }
                c.stroke();
                ui.hot(`c${i}`, x - 1, 0, 17, 18, { click: fn, tip });
            });
            // visor
            rrect(c, 10, 22, 128, 66, k.r, k.lcd, k.edge[1]);
            c.fillStyle = P.playing ? k.on : k.dim;
            c.beginPath();
            if (P.playing) {
                c.moveTo(18, 30);
                c.lineTo(26, 35.5);
                c.lineTo(18, 41);
            } else c.rect(18, 31, 8, 9);
            c.fill();
            const s = P.pos | 0;
            const ds = `${pad2(s / 60)}${pad2(s % 60)}`;
            const blink = !P.playing && P.pos > 0 && os.time % 1 > 0.5;
            [...ds].forEach((d, i) => digit(c, blink ? ' ' : d, 48 + i * 18 + (i > 1 ? 8 : 0), 27, k.on, k.dim));
            blob(c, 86, 34, 1.5, 1.5, k.on);
            blob(c, 86, 43, 1.5, 1.5, k.on);
            vis(c, k, 16, 54, 116, 30);
            ui.hot('vis', 10, 50, 128, 38, { click: () => { S.mode = (S.mode + 1) % 3; }, tip: 'Clique para mudar a visualização' });
            // título com letra rolando
            rrect(c, 146, 22, w - 156, 20, k.r, k.lcd, k.edge[1]);
            const t = P.track;
            const msg = t ? `${P.list.indexOf(t) + 1}. ${t.artist} - ${t.title} (${mmss(P.dur)})  ***  ${P.playing ? P.lyric() : 'pausado'}  ***  ` : 'LHAMP 2.91  ***  arraste uma música, ou só clique em tocar  ***  ';
            c.save();
            c.beginPath();
            c.rect(150, 23, w - 164, 18);
            c.clip();
            c.font = font(12, true, false, MONO);
            const mw = c.measureText(msg).width;
            for (let i = 0; i < 3; i++) text(c, msg, 150 - (S.mq % mw) + i * mw, 32, { mid: true, bold: true, fam: MONO, color: k.txt });
            c.restore();
            const cw = w - 156;
            text(c, P.playing ? `"${P.lyric()}"` : t ? t.artist : 'nada tocando', 146 + cw / 2, 56, { mid: true, align: 'center', size: 11, italic: true, color: S.skin === 1 ? '#0f4a80' : k.txt, max: cw - 4 });
            const tag = (x, s1, s2, tw) => {
                rrect(c, x, 68, tw, 16, 2, k.lcd, k.edge[1]);
                text(c, s1, x + 4, 76, { mid: true, size: 11, bold: true, color: k.txt, fam: MONO });
                text(c, s2, x + tw + 4, 76, { mid: true, size: 10, color: k.cap });
            };
            tag(146, P.cd ? '1411' : '128', 'kbps', 40);
            tag(226, '44', 'kHz', 26);
            text(c, P.cd ? 'CD' : 'estéreo', w - 14, 76, { mid: true, size: 11, bold: true, align: 'right', color: P.playing ? (S.skin === 1 ? '#0f4a80' : k.on) : k.cap });
            // busca
            const sw = w - 20;
            rrect(c, 10, 96, sw, 11, k.r, vgrad(c, 96, 107, 'rgba(0,0,0,.6)', 'rgba(0,0,0,.25)'), k.edge[1]);
            const kx = 10 + (sw - 30) * clamp(P.pos / (P.dur || 1), 0, 1);
            rrect(c, 11, 97, kx - 8, 9, k.r, hgrad(c, 10, w, k.bar[2], k.bar[1]));
            rrect(c, kx, 94, 30, 15, k.r, vgrad(c, 94, 109, ...k.btn), k.edge[1]);
            rect(c, kx + 14, 97, 2, 9, k.ic);
            const seek = (e) => t && P.seek(clamp((e.x - 15) / (sw - 30), 0, 1) * P.dur);
            ui.hot('seek', 10, 92, sw, 19, { down: seek, drag: seek, cursor: 'hand' });
            // transporte
            const tri = (g, x, d) => {
                g.beginPath();
                g.moveTo(x - 4 * d, -5);
                g.lineTo(x + 4 * d, 0);
                g.lineTo(x - 4 * d, 5);
                g.fill();
            };
            const Y = 118;
            const B = [
                ['prev', (g) => { g.fillRect(-7, -5, 2.4, 10); tri(g, 2, -1); }, () => P.next(-1), 'Anterior'],
                ['play', (g) => tri(g, 0.5, 1.25), () => P.play(P.id || P.list[0]?.id, P.cd), 'Tocar'],
                ['pause', (g) => { g.fillRect(-5, -5, 3.4, 10); g.fillRect(1.6, -5, 3.4, 10); }, () => P.toggle(), 'Pausar'],
                ['stop', (g) => g.fillRect(-5, -5, 10, 10), () => P.stop(), 'Parar'],
                ['next', (g) => { g.fillRect(5, -5, 2.4, 10); tri(g, -2, 1); }, () => P.next(), 'Próxima']
            ];
            B.forEach(([id, d, fn, tip], i) => btn(ui, k, id, 10 + i * 31, Y, 29, 26, d, fn, null, tip));
            btn(ui, k, 'ej', 170, Y, 26, 26, (g) => {
                g.beginPath();
                g.moveTo(-6, 1);
                g.lineTo(0, -6);
                g.lineTo(6, 1);
                g.fill();
                g.fillRect(-6, 3, 12, 2.4);
            }, () => (os.disc?.kind === 'audio' && !P.cd ? P.play(os.disc.tracks[0], true) : os.hooks.ejectCd?.()), null, os.disc?.kind === 'audio' && !P.cd ? 'Tocar o CD' : 'Ejetar o CD');
            const lab = (s, dx = 5) => (g) => {
                g.font = font(10, true);
                g.textAlign = 'center';
                g.textBaseline = 'middle';
                g.fillText(s, dx, 0.5);
            };
            btn(ui, k, 'sh', 204, Y, 42, 12, lab('MIX'), () => { P.shuffle = !P.shuffle; }, P.shuffle, 'Ordem aleatória');
            btn(ui, k, 'rp', 204, Y + 14, 42, 12, lab('REP'), () => { P.repeat = !P.repeat; }, P.repeat, 'Repetir');
            btn(ui, k, 'eq', 250, Y, 34, 12, lab('EQ'), () => { S.eq = !S.eq; fit(); }, S.eq, 'Equalizador');
            btn(ui, k, 'pl', 250, Y + 14, 34, 12, lab('LS'), () => { S.pl = !S.pl; fit(); }, S.pl, 'Lista');
            // volume
            const v = os.muted ? 0 : os.volume;
            c.beginPath();
            c.moveTo(290, Y + 22);
            c.lineTo(w - 12, Y + 22);
            c.lineTo(w - 12, Y + 4);
            c.closePath();
            c.fillStyle = 'rgba(0,0,0,.5)';
            c.fill();
            c.save();
            c.clip();
            rect(c, 290, Y, (w - 302) * v, 24, hgrad(c, 290, w - 12, k.bar[2], k.bar[1], k.bar[0]));
            c.restore();
            const sv = (e) => os.setVolume(clamp(e.x / (w - 302), 0, 1), false);
            ui.hot('vol', 290, Y, w - 302, 26, { down: sv, drag: sv, cursor: 'hand', tip: `Volume: ${Math.round(v * 100)}%` });
        }

        function vis(c, k, x, y, w, h) {
            if (S.mode === 1) {
                c.strokeStyle = k.on;
                c.lineWidth = 1.4;
                c.beginPath();
                for (let i = 0; i <= w; i += 2) {
                    const b = S.vals[Math.min(19, (i / w) * 20) | 0];
                    c.lineTo(x + i, y + h / 2 + Math.sin(i * 0.33 + os.time * 21) * b * h * 0.42 * Math.sin((i / w) * Math.PI));
                }
                c.stroke();
                return;
            }
            const bw = w / 20;
            for (let i = 0; i < 20; i++) {
                const bh = S.vals[i] * h;
                if (S.mode === 2) {
                    blob(c, x + (i + 0.5) * bw, y + h - bh * 0.5, bw * 0.9, Math.max(1, bh * 0.56), rgrad(c, x + (i + 0.5) * bw, y + h, Math.max(4, bh), 'rgba(255,240,150,.9)', 'rgba(255,120,20,.6)', 'rgba(200,20,0,.05)'));
                    continue;
                }
                if (bh > 0.6) rect(c, x + i * bw, y + h - bh, bw - 1.4, bh, vgrad(c, y, y + h, ...k.bar));
                rect(c, x + i * bw, y + h - 1.4 - S.peaks[i] * (h - 2), bw - 1.4, 1.4, S.skin === 0 ? '#b9bcc4' : k.on);
            }
        }

        function eq(ui, k, y, w) {
            const c = ui.c;
            cap(ui, k, y, w, 'EQUALIZADOR');
            const lab = (s) => (g) => {
                g.font = font(10, true);
                g.textAlign = 'center';
                g.textBaseline = 'middle';
                g.fillText(s, 4, 0.5);
            };
            btn(ui, k, 'eon', 10, y + 22, 42, 15, lab('LIGA'), () => { S.on = !S.on; sendEq(); }, S.on);
            // curva
            rrect(c, 60, y + 21, 168, 22, k.r, k.lcd, k.edge[1]);
            c.strokeStyle = k.on;
            c.lineWidth = 1.5;
            c.beginPath();
            S.bands.forEach((v, i) => {
                const px = 64 + i * 17.8;
                const py = y + 32 - v * 0.95;
                if (!i) c.moveTo(px, py);
                else c.bezierCurveTo(px - 9, y + 32 - S.bands[i - 1] * 0.95, px - 9, py, px, py);
            });
            c.stroke();
            btn(ui, k, 'pre', 236, y + 22, w - 246, 20, (g) => {
                g.font = font(11, true);
                g.textAlign = 'center';
                g.textBaseline = 'middle';
                g.fillText(S.preset, 0, 0.5);
            }, () => os.wm.popup(win.x + 236, win.y + y + 42, Object.keys(EQ).map((n) => ({ label: n, checked: S.preset === n, action: () => { S.preset = n; S.bands = [...EQ[n]]; sendEq(); win.dirty = true; } }))));
            S.bands.forEach((v, i) => {
                const x = 18 + i * 32.6;
                rrect(c, x + 5, y + 50, 6, 56, 3, vgrad(c, y + 50, y + 106, k.bar[0], k.bar[1], k.bar[2]), k.edge[1]);
                const ky = y + 50 + ((12 - v) / 24) * 46;
                rrect(c, x, ky, 16, 10, 2, vgrad(c, ky, ky + 10, ...k.btn), k.edge[1]);
                text(c, BANDS[i], x + 8, y + 110, { size: 10, align: 'center', color: k.cap });
                const set = (e) => {
                    S.bands[i] = clamp(12 - ((e.y - 9) / 46) * 24, -12, 12);
                    S.preset = 'Meu jeito';
                    sendEq();
                };
                ui.hot(`b${i}`, x - 6, y + 45, 30, 66, { down: set, drag: set, cursor: 'hand' });
            });
        }

        function list(ui, k, y, w) {
            const c = ui.c;
            cap(ui, k, y, w, 'LISTA');
            const L = P.list;
            const lh = H_PL - 56;
            rect(c, 10, y + 20, w - 20, lh, k.list[0], k.edge[1]);
            L.forEach((t, i) => {
                const ry = y + 24 + i * 22;
                const cur = t.id === P.id;
                if (S.sel === t.id) rect(c, 12, ry - 1, w - 24, 21, k.list[3]);
                const o = { mid: true, color: cur ? k.list[2] : k.list[1], bold: cur };
                text(c, `${i + 1}. ${t.artist} - ${t.title}`, 18, ry + 9.5, { ...o, max: w - 80 });
                text(c, mmss(t.secs), w - 18, ry + 9.5, { ...o, align: 'right' });
                ui.hot(`l${i}`, 12, ry - 1, w - 24, 22, { down: () => { S.sel = t.id; }, dbl: () => P.play(t.id, P.cd) });
            });
            const tot = L.reduce((a, t) => a + t.secs, 0);
            const by = y + H_PL - 30;
            const lab = (s) => (g) => {
                g.font = font(11, true);
                g.textAlign = 'center';
                g.textBaseline = 'middle';
                g.fillText(s, 0, 0.5);
            };
            btn(ui, k, 'src1', 10, by, 60, 20, lab('MP3'), () => { if (P.cd) { P.stop(); P.cd = false; } }, !P.cd);
            btn(ui, k, 'src2', 74, by, 60, 20, lab('CD'), () => {
                if (os.disc?.kind === 'audio') P.play(os.disc.tracks[0], true);
                else os.alert({ title: 'Lhamp', text: 'Não há CD de áudio na unidade D:.\nColoque um CD no gabinete e tente de novo.', icon: 'info' });
            }, P.cd);
            btn(ui, k, 'pele', 138, by, 86, 20, lab(`Pele: ${SKINS[S.skin].n}`), () => { S.skin = (S.skin + 1) % SKINS.length; }, null, 'Trocar a pele');
            rrect(c, w - 118, by, 108, 20, k.r, k.lcd, k.edge[1]);
            text(c, `${mmss(P.pos)} / ${mmss(tot)}`, w - 64, by + 10, { mid: true, align: 'center', fam: MONO, size: 11, color: k.txt });
        }
        sendEq();
        return win;
    });
}
