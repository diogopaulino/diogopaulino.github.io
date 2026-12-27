/**
 * Celular de 2004: LCD monocromático 84×48 com SMS, agenda, chamadas, jogos,
 * toques monofônicos, relógio e calculadora.
 *
 * Contrato: `canvas` 672×384 (8 px por célula), `update(dt)` → true se repintou,
 * `press(tecla)` com '0'..'9' '*' '#' 'up' 'down' 'menu' 'c'. O som sai todo por
 * `hooks.notes([[Hz, ms], ...])` (Hz 0 = pausa; lista vazia = silenciar);
 * `hooks.ring(id)` só avisa que algo tocou ('sms' | 'call' | 'alarm').
 */
import { FONT3, FONT5, measure, plot } from './tv/bitfont.js?v=1';
import { relogio } from './relogio.js?v=1';

const LW = 84, LH = 48, CELL = 8;
const LIGHT_TIME = 12;
const TAU = Math.PI * 2;

const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const pad = n => String(Math.floor(n)).padStart(2, '0');
const hhmm = (d = relogio.agora()) => `${pad(d.getHours())}:${pad(d.getMinutes())}`;
const store = {
    get(k, d) { try { const v = localStorage.getItem('beige-box:cel-' + k); return v == null ? d : JSON.parse(v); } catch { return d; } },
    set(k, v) { try { localStorage.setItem('beige-box:cel-' + k, JSON.stringify(v)); } catch { /* sem armazenamento */ } }
};

// ───────────────────────── tela ─────────────────────────

/** Quadro de 1 bit. `mode`: 1 acende, 0 apaga, 2 inverte. */
class Lcd {
    constructor() { this.b = new Uint8Array(LW * LH); this.mode = 1; this.put = (x, y) => this.px(x, y); }
    clear() { this.b.fill(0); this.mode = 1; }
    px(x, y) {
        x = Math.round(x); y = Math.round(y);
        if (x < 0 || y < 0 || x >= LW || y >= LH) return;
        const i = y * LW + x; this.b[i] = this.mode === 2 ? this.b[i] ^ 1 : this.mode;
    }
    rect(x, y, w, h) { x = Math.round(x); y = Math.round(y); for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) this.px(x + i, y + j); }
    box(x, y, w, h) { x = Math.round(x); y = Math.round(y); this.rect(x, y, w, 1); this.rect(x, y + h - 1, w, 1); this.rect(x, y + 1, 1, h - 2); this.rect(x + w - 1, y + 1, 1, h - 2); }
    erase(x, y, w, h) { const m = this.mode; this.mode = 0; this.rect(x, y, w, h); this.mode = m; }
    line(x0, y0, x1, y1) {
        x0 = Math.round(x0); y0 = Math.round(y0); x1 = Math.round(x1); y1 = Math.round(y1);
        const dx = Math.abs(x1 - x0), dy = -Math.abs(y1 - y0), sx = x0 < x1 ? 1 : -1, sy = y0 < y1 ? 1 : -1;
        for (let e = dx + dy; ;) {
            this.px(x0, y0); if (x0 === x1 && y0 === y1) return;
            const e2 = 2 * e; if (e2 >= dy) { e += dy; x0 += sx; } if (e2 <= dx) { e += dx; y0 += sy; }
        }
    }
    ring(cx, cy, r) {
        for (let x = r, y = 0, e = 1 - r; x >= y;) {
            for (const [a, b] of [[x, y], [y, x], [-y, x], [-x, y], [-x, -y], [-y, -x], [y, -x], [x, -y]]) this.px(cx + a, cy + b);
            y++; if (e < 0) e += 2 * y + 1; else { x--; e += 2 * (y - x) + 1; }
        }
    }
    disc(cx, cy, r) { for (let y = -r; y <= r; y++) for (let x = -r; x <= r; x++) if (x * x + y * y <= r * r + r * 0.6) this.px(cx + x, cy + y); }
    art(rows, x, y) { rows.forEach((r, j) => { for (let i = 0; i < r.length; i++) if (r[i] === '#') this.px(x + i, y + j); }); }
    text(s, x, y, { font = FONT5, align = 'left' } = {}) { if (align !== 'left') { const w = measure(font, s); x -= align === 'center' ? w / 2 : w; } plot(font, s, Math.round(x), y, this.put); }
    mid(s, y) { this.text(s, 42, y, { align: 'center' }); }
    small(s, x, y, align) { this.text(s, x, y, { font: FONT3, align }); }
    /** Texto com pixels dobrados (relógio, calculadora). */
    big(s, x, y, align) { const w = measure(FONT5, s) * 2; if (align === 'center') x -= w / 2; if (align === 'right') x -= w; x = Math.round(x); plot(FONT5, s, 0, 0, (a, b) => this.rect(x + a * 2, y + b * 2, 2, 2)); }
    inv(x, y, w, h) { const m = this.mode; this.mode = 2; this.rect(x, y, w, h); this.mode = m; }
    soft(label) { this.mid(label, 40); }
    /** Quadro central de pausa e fim de jogo. */
    panel(title, sub, foot) { this.erase(12, 13, 60, 30); this.box(12, 13, 60, 30); this.mid(title, 16); if (sub) this.mid(sub, 25); this.small(foot, 42, 35, 'center'); }
}

function wrap(s, w, font = FONT5) {
    const out = [];
    for (const para of String(s).split('\n')) {
        let line = '';
        for (const word of para.split(' ')) {
            const t = line ? line + ' ' + word : word;
            if (measure(font, t) <= w) { line = t; continue; }
            if (line) out.push(line);
            line = word;
            while (measure(font, line) > w) { let n = line.length; while (measure(font, line.slice(0, n)) > w) n--; out.push(line.slice(0, n)); line = line.slice(n); }
        }
        out.push(line);
    }
    return out;
}

// ───────────────────────── música ─────────────────────────

const SEMI = { c: 0, d: 2, e: 4, f: 5, g: 7, a: 9, b: 11 };
/** Hz = 440·2^((n−69)/12), com n o número MIDI da nota. */
const hz = (note, oct) => 440 * Math.pow(2, (SEMI[note[0]] + (note[1] === '#' ? 1 : 0) + 12 * (oct + 1) - 69) / 12);
/** "tempo|oitava|notas": cada nota é [duração]nome[#][oitava][.], duração 1 a 16 (padrão 8). */
function parseTune(str) {
    const [bpm, oct, body] = str.split('|'), whole = 240000 / +bpm;
    return body.trim().split(/\s+/).map(tok => {
        const m = /^(\d+)?([a-gp]#?)(\d)?(\.)?$/.exec(tok);
        if (!m) return [0, 0];
        // Dígitos antes do nome são a duração; depois, a oitava.
        const ms = whole / (+m[1] || 8) * (m[4] ? 1.5 : 1);
        return [m[2][0] === 'p' ? 0 : Math.round(hz(m[2], +(m[3] || oct)) * 10) / 10, Math.round(ms)];
    });
}
const TUNES = [
    { id: 'abertura', name: 'Abertura 04', src: '150|5|16e 16g 8b 16a 16g 8e 16d 16e 8g 4a 16e 16g 8b 16d6 16b 8a 16g 16a 8b 4e6 8p 16e6 16d6 8b 16a 16b 8g 4e' },
    { id: 'elise', name: 'Für Elise', src: '125|5|e6 d#6 e6 d#6 e6 b d6 c6 4a p c e a 4b p e g# b 4c6 p e e6 d#6 e6 d#6 e6 b d6 c6 4a p c e a 4b p e c6 b 2a' },
    { id: 'ode', name: 'Ode à Alegria', src: '150|5|4e 4e 4f 4g 4g 4f 4e 4d 4c 4c 4d 4e 4e. 8d 2d 4e 4e 4f 4g 4g 4f 4e 4d 4c 4c 4d 4e 4d. 8c 2c' },
    { id: 'cancan', name: 'Can-Can', src: '190|5|4c d f e d 4g 4g g a e f 4d 4d d f e d c c6 b a g f e d 4c d f e d 4g 4g g a e f 4d 4d d f e d c g d e 4c' },
    { id: 'turca', name: 'Marcha Turca', src: '120|5|16b 16a 16g# 16a 4c6 16d6 16c6 16b 16c6 4e6 16f6 16e6 16d#6 16e6 16b6 16a6 16g#6 16a6 16b6 16a6 16g#6 16a6 4c7 8a6 8c7 8b6 8a6 8g6 8a6 8b6 8a6 8g6 8a6 8b6 8a6 8g6 8f#6 4e6' },
    { id: 'lan', name: 'Lan House', src: '140|5|16a 16p 16a 16c6 16p 16a 16d6 16p 8e6 8c6 16a 16p 16g 16p 16f 16p 16f 16a 16p 16f 16c6 16p 8b 8g 8a 4a' }
];
const SMS_TONE = [[1319, 90], [0, 50], [1319, 90], [0, 50], [1760, 180]];

// ───────────────────────── gente e mensagens ─────────────────────────

const CONTACTS = [
    { name: 'Bia', num: '95550142' }, { name: 'Casa', num: '55500123' }, { name: 'Digão', num: '95550187' }, { name: 'Lan do Zé', num: '55502004' },
    { name: 'Mãe', num: '95550100' }, { name: 'Pizzaria', num: '55507777' }, { name: 'Rafa', num: '95550166' }, { name: 'Vó Lúcia', num: '55500311' }
];
const INBOX = [
    { from: 'Rafa', text: 'mano peguei o Turbo Noturno!! cola aki em casa amanha, traz o memory card', time: '18:42' },
    { from: 'Mãe', text: 'FILHO SAI DA INTERNET QUE EU PRECISO USAR O TELEFONE. BJS MAMAE', time: '17:10' },
    { from: 'Bia', text: 'oiii vc grava akele cd pra mim? bota a do Static Hearts 2x. bjo ;)', time: '15:33' },
    { from: 'Luma Cel', text: 'PROMO: 100 torpedos por R$ 4,90! Envie LUMA para 7007 e fale com a galera.', time: '09:00', read: true }
];
// Respostas: a 1ª regra cujo padrão bate decide; `null` responde qualquer coisa.
const REPLIES = {
    'Bia': [[/cd|grav|m[uú]sica/i, 'ebaaa! pode ser em mp3 tb, cabe umas 150 ne? bjo'], [/amo|gost|namor|linda|s2/i, 'para bobo... :) te ligo no fds. nao conta pro Rafa!!'], [/oi|ol[aá]|eae|td bem/i, 'oiiii sumido! entra no msg instantaneo 9 da noite?'], [/\?/, 'hmm deixa eu ver com a minha mae e te falo'], [null, 'hahaha vc eh mto figura. bjo S2', 'kkkkk ta bom. meu credito ta acabando, bjo!']],
    'Rafa': [[/jog|turbo|corrid|nexus|game|vamo|bora/i, 'demoro! aposto 1 refri q te passo no tunel. DERRAPA no freio, fica a dica'], [/lan/i, 'fechado, 2h na lan do Ze. leva 4 real'], [/save|memory/i, 'NAO APAGA MEU SAVE PELAMORDEDEUS sao 43 horas'], [/bia/i, 'uuuuuh ta apaixonadooo'], [/\?/, 'sei la mano kkk pergunta pro Digao'], [null, 'flw mano, tmj', 'aham. ja zerou o orbital?? o chefe tem 3 fases']],
    'Digão': [[/pc|mem|placa|video|hd/i, 'tenho pente de 128 e uma placa 64 mega. faço por 80 conto pra vc'], [/v[ií]rus|trav/i, 'formata. sempre formata. e nao abre o disquete amarelo'], [null, 'to no serviço, te bato um fio dps', 'blz. baixei o album em 3 noites, ta 97%']],
    'Mãe': [[/internet|telefone|modem/i, 'AGORA QUE E BANDA LARGA PODE LIGAR JUNTO? O MOCO EXPLICOU E EU NAO ENTENDI'], [/comida|jant|almo|fome/i, 'TEM ESTROGONOFE. LAVA A LOUCA DEPOIS. BJS MAMAE'], [/te amo|obrigad|bjo|beijo/i, 'TAMBEM TE AMO FILHO. LEVA CASACO'], [null, 'OK FILHO. COMO COLOCA LETRA PEQUENA NISSO? BJS MAMAE', 'NAO ESQUECE A LICAO. BJS MAMAE']],
    'Lan do Zé': [[null, 'CORUJAO SEXTA 22H AS 6H: R$ 10 c/ 1 refri. Reserve sua maquina!']],
    'Pizzaria': [[/calab|mussa|mista|portug|pizza/i, 'Pedido anotado! 40 min ou a borda sai de graça.'], [null, 'Mande o sabor e o endereço. Hoje: 2 grandes por 25,00']],
    'Vó Lúcia': [[null, 'meu netinho seu primo que digitou essa. vem domingo tem bolo de fuba']],
    '7007': [[null, 'Luma Cel: seu recado vai passar na Vibe TV, canal 7! Fique ligado.']]
};
const TALK = {
    'Bia': ['Oiii! Não posso falar, tô no ônibus.', 'Me manda torpedo, tá? Beijo!'], 'Casa': ['Alô? Filho, você tá ligando do quarto?', 'Desliga e desce que a janta tá pronta!'],
    'Digão': ['Fala! Já reiniciou? Reinicia de novo.', 'Se não voltar, eu passo aí sábado.'], 'Lan do Zé': ['Lan do Zé! Tem três máquinas livres.', 'Corujão na sexta, traz identidade.'],
    'Mãe': ['Oi filho! Já fez a lição?', 'Não fica até tarde no computador.'], 'Pizzaria': ['Boa noite! Meia calabresa, meia mussarela?', 'Anotado. Quarenta minutinhos.'],
    'Rafa': ['E aí mano! Tô no túnel, última volta!', 'Pera... bati. Culpa sua! Liga depois.'], 'Vó Lúcia': ['Alô? Quem é? Fala mais alto!', 'Ah, meu netinho! Vem comer bolo domingo.']
};

/** Letras por tecla no modo multitoque; acentos vêm depois do número. */
const TAP = {
    1: '.,!?1-:;\'"()@/', 2: 'abc2áâãàç', 3: 'def3éê', 4: 'ghi4í', 5: 'jkl5', 6: 'mno6óôõ', 7: 'pqrs7$', 8: 'tuv8ú', 9: 'wxyz9', 0: ' 0',
    '*': [':)', ';)', ':(', ':P', 'S2', '*', '+', '#', '&', '%']
};
const fmtNum = n => /^\d{8}$/.test(n) ? n.slice(0, 4) + '-' + n.slice(4) : n;

// ───────────────────────── ícones ─────────────────────────

// Ícones de 1 bit desenhados em volta de (x, y); `t` em segundos anima.
const ICONS = {
    msg(l, x, y, t) {
        const k = t % 2.4, open = k > 1.4, up = open ? Math.min(6, Math.floor((k - 1.4) * 12)) : 0;
        if (open) {
            l.line(x - 14, y - 6, x - 1, y - 13); l.line(x, y - 13, x + 13, y - 6);
            l.erase(x - 9, y - 6 - up, 18, 14); l.box(x - 9, y - 6 - up, 18, 14);
            for (let i = 0; i < 3; i++) l.rect(x - 6, y - 3 - up + i * 3, 12 - i * 3, 1);
            l.erase(x - 14, y + 1, 28, 11);
            l.rect(x - 14, y - 6, 1, 17); l.rect(x + 13, y - 6, 1, 17); l.rect(x - 14, y + 11, 28, 1);
            l.line(x - 13, y - 5, x - 1, y + 4); l.line(x + 12, y - 5, x, y + 4); l.erase(x - 8, y - 5 - up, 16, Math.max(0, up + 1));
            for (let i = 0; i < 2; i++) if (up > 2 + i * 2) l.rect(x - 6, y - 3 - up + i * 3, 12 - i * 3, 1);
        } else { l.box(x - 14, y - 6, 28, 18); l.line(x - 13, y - 5, x - 1, y + 4); l.line(x + 12, y - 5, x, y + 4); }
        l.line(x - 13, y + 10, x - 5, y + 2); l.line(x + 12, y + 10, x + 4, y + 2);
    },
    book(l, x, y, t) {
        l.box(x - 11, y - 11, 23, 24); l.rect(x - 9, y - 11, 2, 24); for (let i = 0; i < 4; i++) l.rect(x - 14, y - 8 + i * 6, 5, 2);
        const n = Math.floor(t * 1.5) % 3; ['A', 'B', 'C'].forEach((c, i) => { l.small(c, x - 4, y - 8 + i * 7); l.rect(x + 1, y - 6 + i * 7, 7, 1); if (i === n) l.inv(x - 6, y - 9 + i * 7, 16, 7); });
    },
    log(l, x, y, t) {
        l.rect(x - 13, y - 5, 6, 6); l.rect(x - 11, y - 8, 20, 4); l.rect(x + 5, y - 5, 6, 6); l.box(x - 9, y + 2, 16, 10); l.rect(x - 9, y + 3, 16, 1);
        for (let i = 0; i < 3; i++) for (let j = 0; j < 2; j++) l.rect(x - 6 + i * 4, y + 6 + j * 3, 2, 1);
        const k = Math.floor(t * 3) % 4; for (let i = 0; i < k; i++) l.line(x + 11 + i * 2, y - 12 - i, x + 14 + i * 2, y - 7);
    },
    game(l, x, y, t) {
        const a = Math.round(Math.sin(t * 5) * 2);
        l.rect(x - 10, y - 5, 20, 11); l.rect(x - 13, y - 3, 4, 13); l.rect(x + 9, y - 3, 4, 13); l.rect(x - 12, y - 4, 24, 2); l.line(x, y - 6, x + a, y - 12); l.rect(x + a - 1, y - 13, 3, 2);
        l.mode = 0; l.rect(x - 9, y, 5, 1); l.rect(x - 7, y - 2, 1, 5); if (Math.floor(t * 4) % 2) l.rect(x + 3, y + 1, 2, 2); else l.rect(x + 7, y - 2, 2, 2); l.rect(x - 1, y + 3, 3, 1); l.mode = 1;
    },
    tone(l, x, y, t) {
        const b = Math.round(Math.abs(Math.sin(t * 5)) * 4), c = Math.round(Math.abs(Math.sin(t * 5 + 1.2)) * 3);
        l.disc(x - 7, y + 8 - b, 3); l.rect(x - 4, y - 7 - b, 2, 15); l.disc(x + 7, y + 6 - b, 3); l.rect(x + 10, y - 9 - b, 2, 15); for (let i = 0; i < 3; i++) l.line(x - 4, y - 7 - b + i, x + 11, y - 9 - b + i);
        l.disc(x + 18, y + 8 - c, 1); l.rect(x + 19, y + 1 - c, 1, 7); l.disc(x - 18, y - 2 - c, 1); l.rect(x - 17, y - 9 - c, 1, 7);
    },
    clock(l, x, y, t) {
        l.ring(x, y, 11); l.ring(x, y, 10); for (const [a, b] of [[0, -8], [8, 0], [0, 8], [-8, 0]]) l.px(x + a, y + b);
        const m = t * 1.4, h = m / 12 + 5; l.line(x, y, x + Math.sin(m) * 7, y - Math.cos(m) * 7); l.line(x, y, x + Math.sin(h) * 4, y - Math.cos(h) * 4);
        l.line(x - 13, y - 8, x - 8, y - 13); l.line(x + 13, y - 8, x + 8, y - 13); l.line(x - 8, y + 9, x - 10, y + 12); l.line(x + 8, y + 9, x + 10, y + 12);
    },
    calc(l, x, y, t) {
        l.box(x - 9, y - 12, 20, 25); l.rect(x - 7, y - 10, 16, 7); const n = Math.floor(t * 3) % 9;
        l.mode = 0; l.small(['1', '12', '128', '128', '512', '640', '640', '84', '48'][n], x + 8, y - 9, 'right'); l.mode = 1;
        for (let j = 0; j < 3; j++) for (let i = 0; i < 3; i++) (j * 3 + i === n) ? l.rect(x - 7 + i * 6, y - 1 + j * 4, 4, 3) : l.box(x - 7 + i * 6, y - 1 + j * 4, 4, 3);
    },
    tools(l, x, y, t) {
        const a = t * 0.9; l.disc(x - 4, y, 7); for (let i = 0; i < 8; i++) { const b = a + i * TAU / 8; l.disc(x - 4 + Math.cos(b) * 9, y + Math.sin(b) * 9, 1); } l.mode = 0; l.disc(x - 4, y, 3); l.mode = 1;
        const c = -a * 1.7; l.disc(x + 13, y + 6, 4); for (let i = 0; i < 6; i++) l.rect(x + 12.5 + Math.cos(c + i * TAU / 6) * 6, y + 5.5 + Math.sin(c + i * TAU / 6) * 6, 2, 2); l.mode = 0; l.disc(x + 13, y + 6, 1); l.mode = 1;
    },
    call(l, x, y, t) {
        const s = Math.round(Math.sin(t * 40)); l.rect(x - 10 + s, y - 5, 6, 6); l.rect(x - 8 + s, y - 8, 17, 4); l.rect(x + 5 + s, y - 5, 6, 6);
        const k = Math.floor(t * 5) % 3; for (let i = 0; i <= k; i++) { l.rect(x - 14 - i * 3, y - 6 - i, 1, 5 + i * 2); l.rect(x + 14 + i * 3, y - 6 - i, 1, 5 + i * 2); }
    },
    bell(l, x, y, t) { const s = Math.round(Math.sin(t * 22) * 2); l.disc(x + s, y - 4, 5); l.rect(x - 5 + s, y - 4, 11, 7); l.rect(x - 7 + s, y + 3, 15, 2); l.disc(x - s, y + 7, 1); l.line(x - 11, y - 6, x - 13, y); l.line(x + 11, y - 6, x + 13, y); },
    money(l, x, y) { l.box(x - 14, y - 7, 29, 15); l.ring(x, y, 5); l.text('$', x - 2, y - 3); l.rect(x - 11, y, 2, 1); l.rect(x + 10, y, 2, 1); }
};

// ───────────────────────── componentes de tela ─────────────────────────

class List {
    constructor(ph, title, items, { onPick, soft = 'Selec.', empty = 'Vazio', onC } = {}) {
        Object.assign(this, { ph, title, get: typeof items === 'function' ? items : () => items, onPick, softLabel: soft, empty, onC });
        this.i = 0; this.top = 0; this.t = 0; this.fps = 6;
    }
    draw(l) {
        const it = this.get();
        this.i = clamp(this.i, 0, Math.max(0, it.length - 1)); this.top = clamp(this.top, Math.max(0, this.i - 2), this.i);
        if (!it.length) l.mid(this.empty, 20);
        for (let k = 0; k < 3 && this.top + k < it.length; k++) {
            const j = this.top + k, y = 10 + k * 10, s = typeof it[j] === 'string' ? it[j] : it[j].label, tag = it[j].tag || '';
            const room = 78 - (tag ? measure(FONT3, tag) + 3 : 0), w = measure(FONT5, s); let x = 2;
            if (j === this.i && w > room) { const span = w - room + 4; x -= clamp((this.t * 14) % (span + 24) - 12, 0, span); } // o escolhido corre quando não cabe
            l.text(s, x, y + 1); l.erase(2 + room, y, LW, 10); l.erase(0, y, 1, 10);
            if (tag) l.small(tag, 79, y + 2, 'right');
            if (j === this.i) l.inv(0, y, 81, 9);
        }
        l.erase(81, 9, 3, 31);
        if (it.length > 3) { for (let y = 10; y < 40; y += 2) l.px(82, y); const h = Math.max(4, Math.floor(29 * 3 / it.length)); l.rect(82, 10 + (29 - h) * this.i / (it.length - 1), 2, h); }
        l.erase(0, 0, LW, 9); l.text(this.title, 1, 0); l.rect(0, 8, LW, 1);
        l.soft(it.length ? this.softLabel : 'Voltar');
    }
    key(k) {
        const n = this.get().length;
        if (k === 'c') return this.onC ? this.onC() : this.ph.pop();
        if (!n) { if (k === 'menu') this.ph.pop(); return; }
        if (k === 'up' || k === '2') { this.i = (this.i + n - 1) % n; this.t = 0; }
        if (k === 'down' || k === '8') { this.i = (this.i + 1) % n; this.t = 0; }
        if (k === 'menu' || k === '5') this.onPick?.(this.i, this.get()[this.i]);
    }
    tick(dt) { this.t += dt; }
}

class Reader {
    constructor(ph, title, body, { soft = 'Voltar', onMenu } = {}) { this.ph = ph; this.title = title; this.lines = wrap(body, 78); this.o = 0; this.softLabel = soft; this.onMenu = onMenu; this.fps = 0; }
    draw(l) {
        l.small(this.title, 1, 2); l.rect(0, 8, LW, 1);
        for (let i = 0; i < 3 && this.o + i < this.lines.length; i++) l.text(this.lines[this.o + i], 1, 10 + i * 10);
        if (this.lines.length > 3) { if (this.o) l.art(['..#..', '.###.', '#####'], 79, 11); if (this.o + 3 < this.lines.length) l.art(['#####', '.###.', '..#..'], 79, 43); }
        l.soft(this.softLabel);
    }
    key(k) {
        if (k === 'c') this.ph.pop(); if (k === 'menu') this.onMenu ? this.onMenu() : this.ph.pop();
        if (k === 'up' || k === '2') this.o = Math.max(0, this.o - 1); if (k === 'down' || k === '8') this.o = clamp(this.o + 1, 0, Math.max(0, this.lines.length - 3));
    }
}

/** Aviso com ícone que some sozinho. */
class Notice {
    constructor(ph, body, { secs = 1.8, icon = 'ok' } = {}) { Object.assign(this, { ph, lines: wrap(body, 78).slice(0, 2), left: secs, icon, t: 0, fps: 10 }); }
    draw(l) {
        l.box(0, 0, LW, LH);
        if (this.icon === 'ok') for (let i = 0; i < 3; i++) { l.line(35, 13 + i, 40, 18 + i); l.line(40, 18 + i, 51, 6 + i); }
        else if (this.icon === 'x') for (let i = 0; i < 2; i++) { l.line(37 + i, 7, 47 + i, 18); l.line(47 + i, 7, 37 + i, 18); }
        else ICONS[this.icon](l, 42, 15, this.t);
        const y = this.lines.length > 1 ? 28 : 32; this.lines.forEach((s, i) => l.mid(s, y + i * 9));
    }
    key() { this.left = 0; }
    tick(dt) { this.t += dt; if ((this.left -= dt) <= 0) this.ph.remove(this); }
}

// ───────────────────────── telas ─────────────────────────

class Idle {
    constructor(ph) { this.ph = ph; this.fps = 2; this.num = ''; this.t = 0; }
    draw(l) {
        const ph = this.ph, d = relogio.agora();
        if (this.num) {
            const n = this.num; l.small('LIGAR PARA', 1, 2);
            if (measure(FONT5, n) * 2 < 82) l.big(n, 82, 16, 'right'); else wrap(fmtNum(n), 80).slice(-2).forEach((r, i) => l.text(r, 82, 15 + i * 10, { align: 'right' }));
            l.soft('Ligar'); return;
        }
        // antena à esquerda, bateria à direita
        for (let i = 0; i < 4; i++) {
            const y = 33 - i * 8, w = 2 + i;
            if (i < ph.signal) l.rect(0, y, w, 6); else l.rect(0, y + 5, w, 1);
            if (i < ph.battery) l.rect(LW - w, y, w, 6); else l.rect(LW - w, y + 5, w, 1);
        }
        l.line(0, 1, 2, 3); l.line(4, 1, 2, 3); l.rect(2, 1, 1, 7); l.box(80, 1, 4, 7); l.rect(81, 0, 2, 1);
        l.mid('Luma Cel', 0);
        const h = pad(d.getHours()), m = pad(d.getMinutes()), wh = measure(FONT5, h) * 2, wm = measure(FONT5, m) * 2, x = Math.round(42 - (wh + wm + 8) / 2);
        l.big(h, x, 12); l.big(m, x + wh + 8, 12); if (this.t % 1 < 0.5) { l.rect(x + wh + 3, 16, 2, 2); l.rect(x + wh + 3, 21, 2, 2); }
        l.small(`${['DOM', 'SEG', 'TER', 'QUA', 'QUI', 'SEX', 'SÁB'][d.getDay()]} ${pad(d.getDate())}/${pad(d.getMonth() + 1)}`, 42, 31, 'center');
        const un = ph.inbox.some(q => !q.read);
        if (un) { l.box(9, 30, 11, 8); l.line(10, 31, 14, 34); l.line(18, 31, 14, 34); }
        if (ph.alarm.on) l.art(['#.###.#', '.#...#.', '#..#..#', '#..##.#', '.#...#.', '..###..'], 65, 31);
        if (ph.profile) l.small(ph.profile === 1 ? 'V' : 'S', 74, 31);
        l.soft(un ? 'Ler' : 'Menu');
    }
    tick(dt) { this.t += dt; }
    key(k) {
        const ph = this.ph;
        if (/^[0-9*#]$/.test(k)) { if (this.num.length < 18) this.num += k; if (this.num === '*#06#') { this.num = ''; ph.dial('*#06#'); } return; }
        if (k === 'c') { this.num = this.num.slice(0, -1); return; }
        if (k === 'menu') {
            const n = this.num, m = ph.inbox.find(q => !q.read); this.num = '';
            if (n) return ph.dial(n);
            ph.push(ph.menuScreen()); if (m) { ph.push(ph.messagesScreen()); ph.push(ph.inboxScreen()); ph.read(m); }
            return;
        }
        this.num = ''; ph.push(ph.contactsScreen());
    }
}

class Menu {
    constructor(ph, items) { this.ph = ph; this.items = items; this.i = 0; this.t = 0; this.fps = 10; this.slide = 0; }
    draw(l) {
        const it = this.items[this.i];
        ICONS[it.icon](l, 40, 24 + Math.round(this.slide * 20), this.t);
        l.erase(0, 0, LW, 9); l.erase(0, 39, LW, 9); l.text(it.name, 40, 0, { align: 'center' });
        l.small(String(this.i + 1), 83, 1, 'right'); for (let y = 10; y < 40; y += 2) l.px(82, y); l.rect(82, 10 + 24 * this.i / (this.items.length - 1), 2, 6); l.soft('Selec.');
    }
    tick(dt) { this.t += dt; this.slide *= Math.exp(-dt * 16); if (Math.abs(this.slide) < 0.03) this.slide = 0; }
    go(d) { const n = this.items.length; this.i = (this.i + d + n) % n; this.slide = d * 0.8; this.t = 0; }
    key(k) { if (k === 'c') this.ph.pop(); if (k === 'up') this.go(-1); if (k === 'down') this.go(1); if (k === 'menu') this.items[this.i].open(); if (/[1-9]/.test(k) && this.items[k - 1]) { this.i = k - 1; this.t = 0; this.items[this.i].open(); } }
}

/** Editor multitoque: a tecla repetida em até 1 s troca a letra; outra tecla ou a pausa confirma. */
class Editor {
    constructor(ph, { max = 160, onDone } = {}) { Object.assign(this, { ph, text: '', max, onDone, cur: 0, mode: 0, tap: null, t: 0, fps: 5 }); }
    ins(s) { if (this.text.length + s.length > this.max) return false; this.text = this.text.slice(0, this.cur) + s + this.text.slice(this.cur); this.cur += s.length; return true; }
    /** Modo Abc: maiúscula no começo e depois de ponto final. */
    cased(ch) { const before = this.text.slice(0, this.tap ? this.cur - this.tap.len : this.cur); return this.mode === 1 || this.mode === 0 && (!before.trim() || /[.!?]\s$/.test(before)) ? ch.toUpperCase() : ch; }
    key(k) {
        if (k === 'menu') { this.tap = null; return this.onDone(this.text); }
        if (k === 'c') { this.tap = null; if (!this.text) return this.ph.pop(); if (this.cur) { this.text = this.text.slice(0, this.cur - 1) + this.text.slice(this.cur); this.cur--; } return; }
        if (k === 'up' || k === 'down') { this.tap = null; this.cur = clamp(this.cur + (k === 'up' ? -1 : 1), 0, this.text.length); return; }
        if (k === '#') { this.tap = null; this.mode = (this.mode + 1) % 4; return; }
        if (this.mode === 3) { if (k !== '*') this.ins(k); return; }
        const set = TAP[k], tp = this.tap;
        if (tp && tp.k === k && tp.age < 1) {
            const base = this.cur - tp.len; tp.i = (tp.i + 1) % set.length; const c = this.cased(set[tp.i]);
            this.text = this.text.slice(0, base) + c + this.text.slice(this.cur); this.cur = base + c.length; tp.len = c.length; tp.age = 0;
        } else { this.tap = null; const c = this.cased(set[0]); if (this.ins(c)) this.tap = { k, i: 0, len: c.length, age: 0 }; }
    }
    tick(dt) { this.t += dt; if (this.tap && (this.tap.age += dt) >= 1) { this.tap = null; this.ph.dirty = true; } }
    draw(l) {
        l.art(['.....##', '....#.#', '...#.#.', '..#.#..', '.#.#...', '##.....'], 0, 1); l.small(['Abc', 'ABC', 'abc', '123'][this.mode] === 'abc' ? 'a-z' : ['A-z', 'A-Z', '', '1-9'][this.mode], 10, 2); l.small(`${this.max - this.text.length}/1`, 83, 2, 'right'); l.rect(0, 8, LW, 1);
        // Quebra por largura guardando o índice de cada caractere, para achar o cursor.
        const rows = [[]]; let w = 0;
        [...this.text].forEach((c, i) => { const cw = measure(FONT5, c) + 1; if (w + cw > 82) { rows.push([]); w = 0; } rows[rows.length - 1].push([c, w, i]); w += cw; });
        let cr = 0, cx = 0; rows.forEach((r, j) => { for (const [c, x, i] of r) if (i < this.cur) { cr = j; cx = x + measure(FONT5, c) + 1; } });
        const top = Math.max(0, cr - 2);
        for (let j = 0; j < 3; j++) (rows[top + j] || []).forEach(([c, x, i]) => { l.text(c, x + 1, 10 + j * 10); if (this.tap && i >= this.cur - this.tap.len && i < this.cur) l.inv(x, 9 + j * 10, measure(FONT5, c) + 2, 10); });
        if (!this.tap && this.t % 1 < 0.6) l.rect(cx + 1, 10 + (cr - top) * 10, 1, 8);
        l.soft('Opções');
    }
}

class Sending {
    constructor(ph, then) { this.ph = ph; this.then = then; this.t = 0; this.fps = 12; }
    tick(dt) { this.t += dt; if (this.t > 2.6) { this.ph.remove(this); this.then(); } }
    key(k) { if (k === 'c') this.ph.remove(this); }
    draw(l) {
        const k = this.t / 2.6, x = 8 + k * 46, y = 20 - Math.sin(k * Math.PI) * 9;
        l.line(4, 37, 9, 16); l.line(14, 37, 9, 16); l.line(6, 30, 12, 30); l.line(7, 23, 11, 23); // torre
        const n = Math.floor(this.t * 6) % 3; for (let i = 0; i <= n; i++) { l.line(12 + i * 3, 13 - i, 12 + i * 3, 18 + i); l.line(6 - i * 3, 13 - i, 6 - i * 3, 18 + i); }
        l.erase(x, y, 17, 12); l.box(x, y, 17, 12); l.line(x + 1, y + 1, x + 8, y + 6); l.line(x + 15, y + 1, x + 8, y + 6);
        l.box(66, 14, 12, 23); l.rect(68, 17, 8, 7); for (let i = 0; i < 6; i++) l.rect(68 + (i % 3) * 3, 27 + Math.floor(i / 3) * 4, 2, 2);
        l.mid('Enviando', 40);
    }
}

/** Ligação: 'out' chama e atende; 'in' toca até atender. As falas passam uma a uma. */
class Call {
    constructor(ph, { name, num, dir, lines, delay = 3.2, fail }) { Object.assign(this, { ph, name, num, dir, lines, delay, fail, t: 0, talk: 0, li: 0, lt: 0, beep: 0, fps: 10 }); this.st = dir === 'in' ? 'ring' : 'dial'; }
    tick(dt) {
        this.t += dt; const ph = this.ph;
        if (this.st === 'ring') {
            if ((this.beep -= dt) <= 0) this.beep = ph.playRing();
            if (this.t > 22) { ph.silence(); ph.logCall('missed', this.name, this.num); ph.remove(this); ph.push(new Notice(ph, '1 chamada perdida', { icon: 'log', secs: 3 })); }
        } else if (this.st === 'dial') {
            if ((this.beep -= dt) <= 0 && this.t < this.delay) { this.beep = 2.6; ph.hooks.notes?.([[425, 900]]); } // tom de chamada: 425 Hz
            if (this.t > this.delay) { if (this.fail) { ph.hooks.notes?.([[950, 200], [1400, 200], [1800, 200]]); ph.remove(this); ph.push(new Notice(ph, this.fail, { icon: 'x', secs: 3 })); } else this.st = 'talk'; }
        } else if (this.st === 'talk') {
            this.talk += dt; this.lt += dt; const cur = this.lines[this.li] || '';
            if (!this.said) { this.said = 1; this.babble(cur); }
            if (this.lt > 1.6 + cur.length * 0.055) { this.lt = 0; this.said = 0; if (++this.li >= this.lines.length) this.end(); }
        } else if (this.t > 1.6) ph.remove(this);
    }
    /** Voz do outro lado: bipes curtos, um por sílaba, com altura própria de cada contato. */
    babble(s) {
        let h = 0; for (const c of this.name || this.num) h = (h * 31 + c.charCodeAt(0)) % 97;
        const seq = [], base = 190 + h * 1.6; for (let i = 0; i < Math.min(16, s.length / 3); i++) seq.push([base + (s.charCodeAt(i * 3) || 0) * 7 % 90, 55 + (i * 37) % 50], [0, 25]);
        this.ph.hooks.notes?.(seq);
    }
    end() { this.st = 'end'; this.t = 0; this.ph.hooks.notes?.([[425, 180], [0, 160], [425, 180]]); }
    key(k) {
        const ph = this.ph;
        if (this.st === 'ring') {
            if (k === 'menu') { ph.silence(); this.st = 'talk'; this.t = 0; ph.logCall('in', this.name, this.num); }
            if (k === 'c') { ph.silence(); ph.logCall('missed', this.name, this.num); ph.remove(this); }
        } else if (this.st === 'end') ph.remove(this); else if (k === 'c' || k === 'menu') { ph.silence(); this.end(); }
    }
    draw(l) {
        const clock = `${pad(this.talk / 60)}:${pad(this.talk % 60)}`; l.mid(this.name || fmtNum(this.num), 0); l.rect(0, 9, LW, 1);
        if (this.st === 'ring') { ICONS.call(l, 42, 21, this.t); l.small('CHAMANDO', 42, 29, 'center'); return l.soft('Atender'); }
        if (this.st === 'dial') { ICONS.call(l, 42, 21, this.t * 0.4); l.text('Chamando' + '.'.repeat(Math.floor(this.t * 2) % 4), 17, 28); return l.soft('Desligar'); }
        if (this.st === 'end') { l.mid('Fim da ligação', 17); return l.mid(clock, 29); }
        wrap(this.lines[this.li] || '', 82).slice(0, 3).forEach((s, i) => l.text(s, 1, 11 + i * 9)); l.small(clock, 83, 42, 'right'); l.text('Desligar', 1, 40);
    }
}

// ───────────────────────── jogos ─────────────────────────

const span = (a, b, fn) => { const o = []; for (let i = a; i < b; i++) o.push(...fn(i)); return o; };
const MAZES = [
    { name: 'Campo aberto', walls: () => [] },
    { name: 'Caixa', walls: () => [...span(0, 20, x => [[x, 0], [x, 8]]), ...span(1, 8, y => [[0, y], [19, y]])] },
    { name: 'Túnel', walls: () => span(4, 16, x => [[x, 2], [x, 6]]) },
    { name: 'Moinho', walls: () => [...span(0, 6, i => [[i, 6], [19 - i, 2]]), ...span(0, 4, i => [[6, i], [13, 8 - i]])] },
    { name: 'Apartamento', walls: () => [...span(0, 20, x => x === 4 || x === 14 ? [] : [[x, 4]]), ...span(0, 9, y => y === 2 || y === 6 || y === 4 ? [] : [[10, y]])] }
];

/**
 * COBRINHA. Campo 20×9 (célula de 4 px). Passo a cada 0,40 − 0,035·nível segundos.
 * Comida vale o nível; a cada 5 surge um bicho que vale até 10× o nível, caindo com o tempo.
 * Sair por uma borda volta pela outra. Bater em parede ou no corpo termina o jogo.
 */
class Snake {
    constructor(ph) { this.ph = ph; this.lv = store.get('snake-lv', 4); this.mz = store.get('snake-mz', 0); this.fps = 30; this.t = 0; this.best = store.get('snake', 0); this.start(); }
    start() {
        this.wall = MAZES[this.mz].walls(); this.wset = new Set(this.wall.map(([x, y]) => x + y * 20));
        const y = this.mz === 4 ? 2 : 4; this.b = [5, 4, 3, 2].map(x => [x, y]); this.d = [1, 0]; this.q = [];
        this.eat = this.score = this.over = this.grow = this.acc = 0; this.bonus = null; this.pause = false; this.food = null; this.food = this.free(1);
    }
    free(w) {
        for (let n = 0; n < 800; n++) {
            const x = Math.floor(Math.random() * (21 - w)), y = Math.floor(Math.random() * 9); let ok = true;
            for (let i = 0; i < w; i++) if (this.wset.has(x + i + y * 20) || this.b.some(s => s[0] === x + i && s[1] === y) || this.food && this.food[0] === x + i && this.food[1] === y) ok = false;
            if (ok) return [x, y];
        }
        return [0, 0];
    }
    key(k) {
        if (this.over) { if (this.over > 0.8) { if (k === 'menu' || k === '5') this.start(); if (k === 'c') this.ph.pop(); } return; }
        if (k === 'c') { if (this.pause) this.ph.pop(); else this.pause = true; return; }
        if (k === 'menu' || k === '5') { this.pause = !this.pause; return; }
        const d = { 2: [0, -1], up: [0, -1], 8: [0, 1], down: [0, 1], 4: [-1, 0], 6: [1, 0] }[k]; if (!d) return;
        this.pause = false; const last = this.q[this.q.length - 1] || this.d; if (d[0] && last[0] || d[1] && last[1]) return; // só curvas de 90°
        if (this.q.length < 3) this.q.push(d);
    }
    tick(dt) {
        this.t += dt; if (this.over) { this.over += dt; return; } if (this.pause) return;
        if (this.bonus && (this.bonus.left -= dt) <= 0) this.bonus = null;
        this.acc += dt; const s = 0.4 - 0.035 * this.lv; while (this.acc >= s && !this.over) { this.acc -= s; this.move(); }
    }
    move() {
        if (this.q.length) this.d = this.q.shift();
        const x = (this.b[0][0] + this.d[0] + 20) % 20, y = (this.b[0][1] + this.d[1] + 9) % 9;
        if (this.wset.has(x + y * 20) || this.b.some((s, i) => (i < this.b.length - 1 || this.grow) && s[0] === x && s[1] === y)) return this.die();
        this.b.unshift([x, y]); if (this.grow) this.grow--; else this.b.pop();
        if (x === this.food[0] && y === this.food[1]) {
            this.score += this.lv; this.grow++; this.eat++; this.b[0].fat = true; this.ph.beep([[880, 45], [1320, 60]]); this.food = this.free(1);
            if (this.eat % 5 === 0) { const p = this.free(2); this.bonus = { x: p[0], y: p[1], left: 6, kind: this.eat / 5 % 2 }; }
        }
        const q = this.bonus; if (q && y === q.y && (x === q.x || x === q.x + 1)) { this.score += Math.ceil(q.left / 6 * 10) * this.lv; this.grow++; this.b[0].fat = true; this.bonus = null; this.ph.beep([[988, 50], [1319, 50], [1976, 90]]); }
    }
    die() { this.over = 0.01; this.record = this.score > this.best; if (this.record) { this.best = this.score; store.set('snake', this.best); } this.ph.beep([[440, 120], [330, 120], [220, 260]]); this.ph.vibrate(300); }
    draw(l) {
        const X = x => 2 + x * 4, Y = y => 10 + y * 4;
        l.small(String(this.score).padStart(4, '0'), 1, 1); l.small(`R ${this.best}`, 83, 1, 'right'); if (this.bonus) l.rect(26, 2, Math.ceil(this.bonus.left / 6 * 28), 3);
        l.box(0, 8, 84, 40);
        for (const [x, y] of this.wall) { l.box(X(x), Y(y), 4, 4); l.px(X(x) + 1, Y(y) + 1); l.px(X(x) + 2, Y(y) + 2); }
        // Corpo de 3 px por célula, ligado ao vizinho; engorda onde a comida está passando.
        if (!(this.over && this.over < 1.2 && Math.floor(this.over * 8) % 2)) this.b.forEach((s, i) => {
            const [x, y] = s, n = this.b[i - 1], a = X(x), b = Y(y); l.rect(a, b, 3, 3);
            if (n) { const dx = n[0] - x, dy = n[1] - y; if (dx === 1) l.rect(a + 3, b, 1, 3); if (dx === -1) l.rect(a - 1, b, 1, 3); if (dy === 1) l.rect(a, b + 3, 3, 1); if (dy === -1) l.rect(a, b - 1, 3, 1); }
            if (s.fat && i) l.box(a - 1, b - 1, 5, 5); else if (i && i % 2) { l.mode = 0; l.px(a + 1, b + 1); l.mode = 1; }
            if (!i) { l.mode = 0; l.px(a + 1, b + (this.d[1] ? 1 : 0)); l.mode = 1; }
        });
        const [fx, fy] = this.food, a = X(fx), b = Y(fy); l.px(a + 1, b); l.px(a, b + 1); l.px(a + 2, b + 1); l.px(a + 1, b + 2); if (this.t % 0.6 < 0.3) l.px(a + 1, b + 1);
        if (this.bonus) l.art(this.bonus.kind ? ['.#...##.', '#######.', '.######.', '.#....#.'] : ['..####..', '.#.##.#.', '########', '.#.##.#.'], X(this.bonus.x), Y(this.bonus.y));
        if (this.pause) l.panel('Pausa', '', '5 VOLTA  C SAI'); else if (this.over > 1.2) l.panel('Fim!', `${this.score} pts`, this.record ? 'NOVO RECORDE!' : '5 DE NOVO');
    }
}

/**
 * MOTOBOY. Três faixas; 2/8 trocam de faixa. Velocidade v = 26 + 1,1·√distância px/s.
 * Carro ou buraco tira uma das 3 vidas; pizza vale 10, cada 5 px rodados vale 1.
 */
class Moto {
    constructor(ph) { this.ph = ph; this.fps = 30; this.best = store.get('moto', 0); this.t = 0; this.start(); }
    start() { this.lane = 1; this.y = 1; this.dist = this.pts = this.inv = this.over = 0; this.lives = 3; this.ob = []; this.next = 40; this.pause = false; }
    get score() { return this.pts + Math.floor(this.dist / 5); }
    key(k) {
        if (this.over) { if (this.over > 0.8) { if (k === 'menu' || k === '5') this.start(); if (k === 'c') this.ph.pop(); } return; }
        if (k === 'c') { if (this.pause) this.ph.pop(); else this.pause = true; return; } if (k === 'menu' || k === '5') { this.pause = !this.pause; return; }
        if (k === '2' || k === 'up') this.lane = Math.max(0, this.lane - 1); if (k === '8' || k === 'down') this.lane = Math.min(2, this.lane + 1);
    }
    tick(dt) {
        this.t += dt; if (this.over) { this.over += dt; return; } if (this.pause) return;
        const v = 26 + 1.1 * Math.sqrt(this.dist); this.dist += v * dt; this.inv -= dt; this.y += (this.lane - this.y) * (1 - Math.exp(-dt * 16));
        if ((this.next -= v * dt) <= 0) { // sempre sobra uma faixa livre
            const free = Math.floor(Math.random() * 3); for (let r = 0; r < 3; r++) if (r !== free && Math.random() < 0.62) this.ob.push({ x: 88 + Math.random() * 8, r, k: Math.random() < 0.7 ? 'car' : 'hole' });
            if (Math.random() < 0.55) this.ob.push({ x: 90, r: free, k: 'pizza' }); this.next = 34 + Math.random() * 18;
        }
        for (const o of this.ob) {
            o.x -= v * dt; const w = { car: 14, hole: 7, pizza: 7 }[o.k]; if (Math.abs(o.r - this.y) > 0.55 || o.x > 16 || o.x + w < 7) continue;
            if (o.k === 'pizza') { o.x = -99; this.pts += 10; this.ph.beep([[1175, 40], [1568, 70]]); }
            else if (this.inv <= 0) { this.lives--; this.inv = 1.5; this.ph.beep([[196, 90], [147, 160]]); this.ph.vibrate(180); if (!this.lives) { this.over = 0.01; this.record = this.score > this.best; if (this.record) { this.best = this.score; store.set('moto', this.best); } } }
        }
        this.ob = this.ob.filter(o => o.x > -18);
    }
    draw(l) {
        l.small(String(this.score).padStart(4, '0'), 1, 1); for (let i = 0; i < this.lives; i++) l.art(['#.#', '###', '.#.'], 69 + i * 5, 2);
        const o = this.dist % 12, h = this.dist * 0.3 % 28;
        for (let i = 0; i < 5; i++) { const x = i * 28 - h; l.rect(x, 9, 9, 5); l.mode = 0; for (const a of [2, 5]) l.rect(x + a, 10, 2, 2); l.mode = 1; l.box(x + 12, 11, 7, 3); l.disc(x + 23, 10, 1); l.px(x + 23, 12); l.px(x + 23, 13); }
        l.rect(0, 14, 84, 1); l.rect(0, 47, 84, 1); for (let r = 1; r < 3; r++) for (let i = 0; i < 9; i++) l.rect(i * 12 - o, 14 + r * 11, 6, 1);
        for (const b of this.ob) {
            const y = 16 + b.r * 11;
            if (b.k === 'car') l.art(['...######.....', '..#..##..#....', '.############.', '##############', '##..######..##', '..##......##..', '..##......##..'], b.x, y + 1);
            else if (b.k === 'hole') l.art(['.#####.', '##.#.##', '#.#.#.#', '.#####.'], b.x, y + 3); else l.art(['#######', '#.#.##.', '.####..', '.#.#...', '..#....'], b.x, y + 2);
        }
        if (this.inv <= 0 || Math.floor(this.t * 12) % 2) l.art(['...##......', '..###......', '##.##.#....', '#####.##...', '##.######..', '.#######.#.', '#.#.##.#.#.', '.#......#..'], 6, Math.round(15 + this.y * 11) + (Math.floor(this.t * 14) % 5 ? 1 : 0));
        if (this.pause) l.panel('Pausa', '', '5 VOLTA  C SAI'); else if (this.over) l.panel('Fim!', `${this.score} pts`, this.record ? 'NOVO RECORDE!' : '5 DE NOVO');
    }
}

// ───────────────────────── utilidades ─────────────────────────

const NOTE_RE = /^(\d+)([a-gp])(#?)(\d)?$/;
const SOLFA = { c: 'dó', d: 'ré', e: 'mi', f: 'fá', g: 'sol', a: 'lá', b: 'si' };

/** Compositor: 1–7 notas, 0 pausa, 8/9 duração, * oitava, # sustenido, C apaga. */
class Composer {
    constructor(ph) { this.ph = ph; this.n = store.get('tune', []); this.bpm = store.get('tune-bpm', 140); this.dur = 8; this.oct = 5; this.fps = 3; this.t = 0; }
    src() { return `${this.bpm}|5|${this.n.join(' ')}`; }
    hear() { this.ph.beep(parseTune(`${this.bpm}|5|${this.n[this.n.length - 1]}`)); }
    edit(fn) { const i = this.n.length - 1; if (i < 0) return; const m = NOTE_RE.exec(this.n[i]); fn(m); this.n[i] = m[1] + m[2] + (m[2] === 'p' ? '' : m[3] + m[4]); this.hear(); }
    key(k) {
        const D = [1, 2, 4, 8, 16], room = this.n.length < 50;
        if (/[1-7]/.test(k)) { if (room) { this.n.push(this.dur + 'cdefgab'[k - 1] + this.oct); this.hear(); } }
        else if (k === '0') { if (room) this.n.push(this.dur + 'p'); }
        else if (k === '8' || k === '9') { this.dur = D[clamp(D.indexOf(this.dur) + (k === '8' ? 1 : -1), 0, 4)]; this.edit(m => { m[1] = this.dur; }); }
        else if (k === '*') { this.oct = this.oct === 6 ? 4 : this.oct + 1; this.edit(m => { m[4] = this.oct; }); }
        else if (k === '#') this.edit(m => { m[3] = m[3] || 'eb'.includes(m[2]) ? '' : '#'; });
        else if (k === 'c') { if (this.n.length) this.n.pop(); else this.ph.pop(); }
        else if (k === 'menu') this.options();
    }
    options() {
        const ph = this.ph;
        ph.push(new List(ph, 'Compositor', () => ['Tocar', 'Salvar toque', { label: 'Andamento', tag: String(this.bpm) }, 'Limpar tudo', 'Ajuda'], {
            onPick: i => {
                if (i === 0 && this.n.length) ph.hooks.notes?.(parseTune(this.src()));
                if (i === 1) { ph.pop(); if (!this.n.length) return ph.push(new Notice(ph, 'Música vazia', { icon: 'x' })); store.set('tune', this.n); store.set('tune-bpm', this.bpm); ph.custom = this.src(); ph.tone = 'meu'; store.set('tone', 'meu'); ph.push(new Notice(ph, 'Toque salvo')); }
                if (i === 2) this.bpm = this.bpm >= 220 ? 80 : this.bpm + 20;
                if (i === 3) { this.n = []; ph.pop(); }
                if (i === 4) ph.push(new Reader(ph, 'AJUDA', '1 a 7: dó a si\n0: pausa\n8 encurta\n9 alonga\n*: oitava\n#: sustenido\nC: apaga'));
            }
        }));
    }
    tick(dt) { this.t += dt; }
    draw(l) {
        l.small(`COMPOR ${this.n.length}/50`, 1, 2); l.small(`1/${this.dur} O${this.oct}`, 83, 2, 'right'); l.rect(0, 8, LW, 1); if (!this.n.length) l.mid('Toque 1 a 7', 20);
        const rows = [[]]; let w = 0;
        for (const s of this.n) { const m = NOTE_RE.exec(s), t = m[1] + (m[2] === 'p' ? '-' : SOLFA[m[2]] + m[3] + ({ 4: '▼', 6: '▲' }[m[4]] || '')), cw = measure(FONT5, t) + 4; if (w + cw > 86) { rows.push([]); w = 0; } rows[rows.length - 1].push([t, w]); w += cw; }
        const top = Math.max(0, rows.length - 3); rows.slice(top).forEach((r, j) => r.forEach(([t, x]) => l.text(t, x + 1, 10 + j * 10)));
        if (this.n.length && this.t % 1 < 0.6) l.rect(Math.min(82, w), 10 + (rows.length - 1 - top) * 10, 1, 8); l.soft('Opções');
    }
}

/** Calculadora: * troca a operação, # é a vírgula, Menu é o igual. Avalia da esquerda para a direita. */
class Calc {
    constructor(ph) { this.ph = ph; this.fps = 0; this.zero(); }
    zero() { this.a = null; this.op = ''; this.s = ''; this.done = false; }
    val() { return parseFloat(this.s.replace(',', '.')) || 0; }
    run() { const b = this.val(), a = this.a; return this.op === '+' ? a + b : this.op === '-' ? a - b : this.op === '×' ? a * b : b ? a / b : NaN; }
    show(v) { return !isFinite(v) ? 'Erro' : Math.abs(v) >= 1e9 ? v.toExponential(3).replace('.', ',') : String(+v.toPrecision(9)).replace('.', ','); }
    key(k) {
        const O = ['+', '-', '×', '÷'];
        if (/[\d#]/.test(k) && this.done) this.zero();
        if (/\d/.test(k)) { if (this.s.replace(/\D/g, '').length < 9) this.s = this.s === '0' ? k : this.s + k; }
        else if (k === '#') { if (!this.s.includes(',')) this.s = (this.s || '0') + ','; }
        else if (k === '*' || k === 'up' || k === 'down') { if (this.op && !this.s) this.op = O[(O.indexOf(this.op) + (k === 'up' ? 3 : 1)) % 4]; else { this.a = this.op ? this.run() : this.val(); this.op = O[0]; this.s = ''; this.done = false; } }
        else if (k === 'menu') { if (this.op && this.s) { const r = this.show(this.run()); this.zero(); this.s = r; this.done = true; } }
        else if (k === 'c') { if (this.s && !this.done) this.s = this.s.slice(0, -1); else if (this.s || this.op) this.zero(); else this.ph.pop(); }
    }
    draw(l) {
        l.box(0, 0, 84, 28); if (this.op) { l.text(this.show(this.a), 72, 3, { align: 'right' }); l.text(this.op, 75, 3); }
        const s = this.s || (this.op ? '' : '0'); if (measure(FONT5, s) * 2 < 78) l.big(s, 81, 12, 'right'); else l.text(s, 81, 16, { align: 'right' });
        l.small('* CONTA  # VÍRG.', 42, 32, 'center'); l.soft('Igual');
    }
}

class Stopwatch {
    constructor(ph) { this.ph = ph; this.fps = 15; this.run = false; this.v = 0; this.laps = []; }
    tick(dt) { if (this.run) this.v += dt; }
    fmt(v) { return `${pad(v / 60)}:${pad(v % 60)},${Math.floor(v * 10 % 10)}`; }
    key(k) { if (k === 'menu' || k === '5') { this.run = !this.run; this.ph.beep([[1200, 40]]); } if ((k === 'down' || k === '8') && this.run) this.laps.unshift(this.v); if (k === 'c') { if (this.run) this.run = false; else if (this.v) { this.v = 0; this.laps = []; } else this.ph.pop(); } }
    draw(l) { l.small('CRONÔMETRO', 42, 2, 'center'); l.big(this.fmt(this.v), 42, 10, 'center'); if (this.laps.length) this.laps.slice(0, 2).forEach((v, i) => l.small(`V${this.laps.length - i} ${this.fmt(v)}`, 42, 27 + i * 6, 'center')); else l.small('8 VOLTA  C ZERA', 42, 30, 'center'); l.soft(this.run ? 'Parar' : 'Iniciar'); }
}

class Analog {
    constructor(ph) { this.ph = ph; this.fps = 4; }
    key(k) { if (k === 'c' || k === 'menu') this.ph.pop(); }
    draw(l) {
        const d = relogio.agora(), x = 23, y = 24, m = d.getMinutes() / 60 * TAU, h = (d.getHours() % 12 + d.getMinutes() / 60) / 12 * TAU, s = d.getSeconds() / 60 * TAU; l.ring(x, y, 22);
        const hand = (a, r0, r1) => l.line(x + Math.sin(a) * r0, y - Math.cos(a) * r0, x + Math.sin(a) * r1, y - Math.cos(a) * r1);
        for (let i = 0; i < 12; i++) hand(i / 12 * TAU, i % 3 ? 19 : 16, 20); hand(h, 0, 10); l.line(x + 1, y, x + 1 + Math.sin(h) * 10, y - Math.cos(h) * 10); hand(m, 0, 16); hand(s, 0, 18); l.disc(x, y, 1);
        l.text(hhmm(d), 67, 10, { align: 'center' }); l.small(`${pad(d.getDate())}/${pad(d.getMonth() + 1)}`, 67, 22, 'center'); l.small('2004', 67, 29, 'center');
    }
}

class AlarmSet {
    constructor(ph) { this.ph = ph; this.s = ph.alarm.at.replace(':', ''); this.i = 0; this.fps = 3; this.t = 0; }
    tick(dt) { this.t += dt; }
    key(k) {
        if (/\d/.test(k)) { let s = this.s.slice(0, this.i) + k + this.s.slice(this.i + 1); if (this.i === 0 && k === '2' && +s[1] > 3) s = '20' + s.slice(2); if (+s.slice(0, 2) < 24 && +s[2] < 6) { this.s = s; this.i = (this.i + 1) % 4; } }
        if (k === 'up') this.i = (this.i + 3) % 4; if (k === 'down') this.i = (this.i + 1) % 4; if (k === 'c') this.ph.pop();
        if (k === 'menu') { const a = this.ph.alarm; a.at = this.s.slice(0, 2) + ':' + this.s.slice(2); a.on = true; a.fired = ''; store.set('alarm', a); this.ph.pop(); this.ph.push(new Notice(this.ph, `Alarme às ${a.at}`, { icon: 'bell' })); }
    }
    draw(l) {
        l.small('HORA DO ALARME', 42, 2, 'center'); [...this.s].forEach((c, j) => { const x = 14 + j * 13 + (j > 1 ? 7 : 0); l.big(c, x + 5, 13, 'center'); if (j === this.i && this.t % 0.8 < 0.5) l.rect(x, 30, 11, 2); });
        l.rect(41, 17, 2, 2); l.rect(41, 23, 2, 2); l.soft('Salvar');
    }
}

class AlarmRing {
    constructor(ph) { this.ph = ph; this.t = 0; this.fps = 12; this.b = 0; }
    tick(dt) { this.t += dt; if ((this.b -= dt) <= 0) { this.b = 1.2; this.ph.hooks.notes?.([[1568, 90], [0, 60], [1568, 90], [0, 60], [1568, 90], [0, 60], [1568, 160]]); this.ph.hooks.vibrate?.(300); this.ph.light(); } if (this.t > 60) this.stop(); }
    stop() { this.ph.silence(); this.ph.remove(this); }
    key(k) {
        if (k === 'menu') { this.ph.snooze = hhmm(new Date(relogio.agora().getTime() + 5 * 60000)); this.stop(); this.ph.push(new Notice(this.ph, 'Soneca de 5 min', { icon: 'bell' })); }
        if (k === 'c') { this.ph.snooze = null; this.stop(); }
    }
    draw(l) { ICONS.bell(l, 42, 13, this.t); l.mid('Acorda!', 26); l.small('C PARA', 1, 42); l.text('Soneca', 83, 40, { align: 'right' }); }
}

class Boot {
    constructor(ph) { this.ph = ph; this.t = 0; this.fps = 20; }
    tick(dt) { if (!this.t) this.ph.beep([[659, 110], [784, 110], [988, 110], [1319, 260]]); this.t += dt; if (this.t > 2.4) this.ph.remove(this); }
    key() { }
    draw(l) {
        const k = this.t; for (let i = 0; i < 4; i++) { const r = Math.round((k * 22 + i * 13) % 52); if (r > 14) l.ring(42, 19, r); }
        l.disc(42, 19, Math.min(11, Math.floor(k * 18))); if (k > 0.6) { l.mode = 0; l.big('L', 43, 13, 'center'); l.mode = 1; }
        if (k > 1) { l.erase(14, 37, 56, 11); l.mid('Luma Cel', 39); }
    }
}

// ───────────────────────── aparelho ─────────────────────────

export class CellPhone {
    constructor({ hooks = {} } = {}) {
        this.hooks = hooks;
        this.canvas = document.createElement('canvas'); this.canvas.width = LW * CELL; this.canvas.height = LH * CELL; this.g = this.canvas.getContext('2d');
        this.lcd = new Lcd(); this.val = new Float32Array(LW * LH); // tom atual de cada cristal (resposta lenta do LCD)
        this.on = true; this.backlight = 0; this.lit = 0; this.dirty = true; this.acc = 0; this.shown = -1;
        this.signal = 4; this.battery = 3; this.life = 0;
        this.inbox = INBOX.map(m => ({ ...m })); this.outbox = []; this.queue = [];
        this.calls = { out: [{ name: 'Rafa', num: '95550166', at: '16:20' }], in: [{ name: 'Mãe', num: '95550100', at: '12:05' }], missed: [{ name: 'Bia', num: '95550142', at: '19:01' }] };
        this.credit = 7.4; this.profile = 0; this.tone = store.get('tone', 'abertura'); this.alarm = store.get('alarm', { at: '06:30', on: false }); this.alarm.fired = ''; this.snooze = null;
        const mine = store.get('tune', null); this.custom = mine?.length ? `${store.get('tune-bpm', 140)}|5|${mine.join(' ')}` : null;
        this.motherCall = 170; // a mãe liga uma vez, se o aparelho estiver em repouso
        this.stack = [new Idle(this)]; this.layers();
    }

    // pilha de telas
    get top() { return this.stack[this.stack.length - 1]; }
    push(s) { this.stack.push(s); this.dirty = true; }
    pop() { if (this.stack.length > 1) this.stack.pop(); this.dirty = true; }
    remove(s) { const i = this.stack.indexOf(s); if (i > 0) this.stack.splice(i, 1); this.dirty = true; }
    home() { this.stack.length = 1; this.stack[0].num = ''; this.dirty = true; }
    light() { this.lit = LIGHT_TIME; }
    beep(seq) { if (this.profile < 2) this.hooks.notes?.(seq); }
    silence() { this.hooks.notes?.([]); }
    vibrate(ms) { if (this.profile < 2) this.hooks.vibrate?.(ms); }

    togglePower() {
        this.on = !this.on; this.silence(); this.home();
        if (this.on) { this.push(new Boot(this)); this.light(); } else this.lit = 0;
    }

    press(key) {
        const k = key === 'ok' ? 'menu' : String(key);
        if (!this.on || !/^([0-9*#]|up|down|menu|c)$/.test(k)) return;
        this.light(); const s = this.top;
        // Jogos e compositor têm som próprio; nas demais telas a tecla soa.
        if (this.profile < 2 && !(s instanceof Snake || s instanceof Moto || s instanceof Composer || s instanceof Boot)) this.hooks.key?.(k);
        s.key(k); this.dirty = true;
    }

    /** Recebe um SMS (o quarto também pode chamar: `phone.receive('Rafa', 'texto')`). */
    receive(from, text) {
        this.inbox.unshift({ from, text, time: hhmm() }); if (this.inbox.length > 20) this.inbox.pop();
        if (!this.on) return;
        this.light(); this.hooks.ring?.('sms'); if (this.profile === 0) this.hooks.notes?.(SMS_TONE); this.vibrate(250);
        this.hold(); const s = this.top; if (!(s instanceof Call || s instanceof Editor || s instanceof AlarmRing)) this.push(new Notice(this, `Mensagem de ${from}`, { icon: 'msg', secs: 3.2 }));
    }
    /** Ligação recebida. */
    incoming(name, lines) { if (!this.on || this.top instanceof Call) return; this.light(); this.hooks.ring?.('call'); this.hold(); this.push(new Call(this, { name, num: CONTACTS.find(q => q.name === name)?.num || '', dir: 'in', lines })); }
    hold() { const s = this.top; if ((s instanceof Snake || s instanceof Moto) && !s.over) s.pause = true; }
    /** Toca o toque escolhido e devolve quanto esperar até repetir, em segundos. */
    playRing() {
        if (this.profile === 2) return 3;
        this.hooks.vibrate?.(500); const seq = this.toneSeq(this.tone); if (this.profile === 0) this.hooks.notes?.(seq);
        return Math.max(2, seq.reduce((a, n) => a + n[1], 0) / 1000 + 0.8);
    }
    toneSeq(id) { return parseTune(id === 'meu' && this.custom ? this.custom : (TUNES.find(t => t.id === id) || TUNES[0]).src); }
    logCall(kind, name, num) { this.calls[kind].unshift({ name, num, at: hhmm() }); this.calls[kind].length = Math.min(8, this.calls[kind].length); }
    balance() { return new Notice(this, `Saldo R$ ${this.credit.toFixed(2).replace('.', ',')}`, { icon: 'money', secs: 2.6 }); }

    // ───────────── telas montadas ─────────────
    menuScreen() {
        const go = fn => () => this.push(fn());
        return new Menu(this, [
            { name: 'Mensagens', icon: 'msg', open: go(() => this.messagesScreen()) }, { name: 'Agenda', icon: 'book', open: go(() => this.contactsScreen()) },
            { name: 'Chamadas', icon: 'log', open: go(() => this.logScreen()) }, { name: 'Jogos', icon: 'game', open: go(() => this.gamesScreen()) },
            { name: 'Toques', icon: 'tone', open: go(() => this.tonesScreen()) }, { name: 'Relógio', icon: 'clock', open: go(() => this.clockScreen()) },
            { name: 'Calculadora', icon: 'calc', open: go(() => new Calc(this)) }, { name: 'Ajustes', icon: 'tools', open: go(() => this.settingsScreen()) }
        ]);
    }
    messagesScreen() {
        return new List(this, 'Mensagens', () => ['Escrever', { label: 'Entrada', tag: String(this.inbox.length) }, { label: 'Enviadas', tag: String(this.outbox.length) }, 'Saldo'], {
            onPick: i => {
                if (i === 0) this.compose(); if (i === 1) this.push(this.inboxScreen()); if (i === 3) this.push(this.balance());
                if (i === 2) this.push(new List(this, 'Enviadas', () => this.outbox.map(m => ({ label: m.to, tag: m.time, m })), { onPick: (_, r) => this.push(new Reader(this, `PARA ${r.m.to}`, r.m.text)) }));
            }
        });
    }
    inboxScreen() { return new List(this, 'Entrada', () => this.inbox.map(m => ({ label: (m.read ? '' : '►') + m.from, tag: m.time, m })), { soft: 'Ler', onPick: (_, r) => this.read(r.m) }); }
    read(m) {
        m.read = true; const known = CONTACTS.find(c => c.name === m.from);
        const act = (_, o) => {
            this.pop();
            if (o === 'Responder') this.compose(m.from); else if (o === 'Ligar') this.dial(known.num);
            else { this.inbox = this.inbox.filter(q => q !== m); this.pop(); this.push(new Notice(this, 'Apagada')); }
        };
        this.push(new Reader(this, `${m.from}  ${m.time}`, m.text, { soft: 'Opções', onMenu: () => this.push(new List(this, m.from, known ? ['Responder', 'Ligar', 'Apagar'] : ['Apagar'], { onPick: act })) }));
    }
    compose(to) {
        const ed = new Editor(this, {
            onDone: text => {
                if (!text.trim()) return this.push(new Notice(this, 'Mensagem vazia', { icon: 'x', secs: 1.2 }));
                this.push(new List(this, 'Opções', [to ? `Enviar p/ ${to}` : 'Enviar para...', 'Limpar texto', 'Descartar'], {
                    onPick: i => {
                        this.pop();
                        if (i === 1) { ed.text = ''; ed.cur = 0; } else if (i === 2) this.pop(); else if (to) this.send(ed, to, text);
                        else this.push(new List(this, 'Enviar para', [...CONTACTS.map(c => c.name), '7007'], { soft: 'Enviar', onPick: (_, n) => { this.pop(); this.send(ed, n, text); } }));
                    }
                }));
            }
        });
        this.push(ed);
    }
    send(ed, to, text) {
        if (this.credit < 0.31) return this.push(new Notice(this, 'Sem saldo. Disque *555#', { icon: 'x', secs: 3 }));
        this.push(new Sending(this, () => {
            this.credit -= 0.31; this.outbox.unshift({ to, text, time: hhmm() }); this.remove(ed); this.push(new Notice(this, 'Mensagem enviada')); this.beep([[1047, 60], [1568, 90]]);
            const rules = REPLIES[to]; if (!rules) return;
            const pool = rules.find(([re]) => !re || re.test(text)).slice(1); this.sent = (this.sent || 0) + 1;
            this.queue.push({ in: 5 + Math.random() * 5, from: to, text: pool[this.sent % pool.length] });
        }));
    }
    contactsScreen() { return new List(this, 'Agenda', CONTACTS.map(c => ({ label: c.name, c })), { onPick: (_, { c }) => this.push(new List(this, c.name, ['Ligar', 'Enviar SMS', fmtNum(c.num)], { onPick: i => i === 1 ? this.compose(c.name) : this.dial(c.num) })) }); }
    logScreen() {
        const kinds = [['Perdidas', 'missed'], ['Recebidas', 'in'], ['Discadas', 'out']];
        return new List(this, 'Chamadas', kinds.map(([t, k]) => ({ label: t, k })), { onPick: (_, { label, k }) => this.push(new List(this, label, () => this.calls[k].map(c => ({ label: c.name || fmtNum(c.num), tag: c.at, c })), { soft: 'Ligar', empty: 'Nenhuma', onPick: (_i, r) => this.dial(r.c.num) })) });
    }
    gamesScreen() { return new List(this, 'Jogos', ['Cobrinha', 'Motoboy'], { onPick: i => this.push(i ? this.motoScreen() : this.snakeScreen()) }); }
    motoScreen() { return new List(this, 'Motoboy', () => ['Jogar', { label: 'Recorde', tag: String(store.get('moto', 0)) }, 'Ajuda'], { onPick: j => { if (j === 0) this.push(new Moto(this)); if (j === 2) this.push(new Reader(this, 'AJUDA', '2 e 8 trocam de faixa. Pegue as pizzas e fuja de carros e buracos. 5 pausa.')); } }); }
    snakeScreen() {
        const mz = () => store.get('snake-mz', 0), lv = () => store.get('snake-lv', 4);
        return new List(this, 'Cobrinha', () => ['Novo jogo', { label: 'Nível', tag: String(lv()) }, { label: 'Paredes', tag: ['SEM', 'CAIXA', 'TÚNEL', 'MOINHO', 'APÊ'][mz()] }, { label: 'Recorde', tag: String(store.get('snake', 0)) }, 'Ajuda'], {
            onPick: j => {
                if (j === 0) this.push(new Snake(this)); if (j === 1) store.set('snake-lv', lv() % 9 + 1);
                if (j === 2) this.push(new List(this, 'Paredes', MAZES.map(m => m.name), { onPick: n => { store.set('snake-mz', n); this.pop(); } }));
                if (j === 4) this.push(new Reader(this, 'AJUDA', '2, 4, 6 e 8 viram a cobra. Coma e cresça sem bater em você nem nas paredes. O bicho dura 6 s. 5 pausa.'));
            }
        });
    }
    tonesScreen() {
        const quiet = () => { this.silence(); this.pop(); };
        return new List(this, 'Toques', () => [...TUNES.map(t => ({ label: t.name, tag: this.tone === t.id ? '♪' : '', id: t.id })), { label: 'Minha música', tag: this.tone === 'meu' ? '♪' : '', id: 'meu' }, { label: 'Compositor', id: 'comp' }], {
            soft: 'Ouvir', onC: quiet, onPick: (_, r) => {
                if (r.id === 'comp') return this.push(new Composer(this));
                if (r.id === 'meu' && !this.custom) return this.push(new Notice(this, 'Crie uma no Compositor', { icon: 'tone' }));
                const hear = () => this.hooks.notes?.(this.toneSeq(r.id)); hear();
                this.push(new List(this, r.label, ['Usar este', 'Ouvir de novo'], { onC: quiet, onPick: j => { if (j) return hear(); this.tone = r.id; store.set('tone', r.id); quiet(); this.push(new Notice(this, 'Toque escolhido', { icon: 'tone' })); } }));
            }
        });
    }
    clockScreen() {
        return new List(this, 'Relógio', () => ['Ver relógio', { label: 'Alarme', tag: this.alarm.on ? this.alarm.at : 'NÃO' }, 'Acertar alarme', 'Cronômetro'], {
            onPick: i => { if (i === 0) this.push(new Analog(this)); if (i === 1) { this.alarm.on = !this.alarm.on; store.set('alarm', this.alarm); } if (i === 2) this.push(new AlarmSet(this)); if (i === 3) this.push(new Stopwatch(this)); }
        });
    }
    settingsScreen() {
        return new List(this, 'Ajustes', () => [{ label: 'Perfil', tag: ['NORMAL', 'VIBRA', 'MUDO'][this.profile] }, 'Saldo', 'Sobre'], {
            onPick: i => {
                if (i === 0) { this.profile = (this.profile + 1) % 3; if (this.profile === 1) this.vibrate(250); if (this.profile === 2) this.silence(); }
                if (i === 1) this.push(this.balance()); if (i === 2) this.push(new Reader(this, 'SOBRE', 'Luma L-84\nTela 84×48\n8 contatos, 20 SMS, 0 câmeras.\nDica: disque *2004#'));
            }
        });
    }

    /** Disca um número: contatos, serviços e segredos. */
    dial(num) {
        const out = (name, lines, o = {}) => { this.logCall('out', name, num); this.push(new Call(this, { name, num, dir: 'out', lines, ...o })); };
        const c = CONTACTS.find(q => q.num === num), d = relogio.agora();
        if (num === '*#06#') return this.push(new Reader(this, 'IMEI', '35 2004 08 451312 7'));
        if (num === '*2004#') { this.beep(parseTune(TUNES[5].src)); return this.push(new Reader(this, 'SEGREDO', 'Você achou o código secreto! Agora disque 2004 e fale com o futuro.')); }
        if (num === '*555#') { this.credit += 10; return this.push(new Notice(this, 'Recarga de R$ 10', { icon: 'money', secs: 3 })); }
        if (num === '*500#') return this.push(this.balance());
        if (num === '130') return out('Hora certa', [`São ${d.getHours()} horas e ${d.getMinutes()} minutos.`, 'Um oferecimento Relógios Pontual.']);
        if (num === '190') return out('190', ['Polícia. Qual a emergência?', 'Trote ocupa a linha de quem precisa.']);
        if (num === '2004') { this.queue.push({ in: 14, from: 'Futuro', text: 'Daqui a 20 anos esse aparelho cabe num site. Guarda o CD azul. Assinado: vc.' }); return out('???', ['Alô? Aqui é você, só que bem depois.', 'O disquete some. A cobrinha, não.', 'Grava tudo em mais de um CD, tá?']); }
        if (num === '0800773000') { this.queue.push({ in: 14, from: 'Compre Já', text: 'Pedido 2004-771: 2 Mixomatic Turbo. Entrega em 45 dias uteis. Frutas nao inclusas.' }); return out('Compre Já', ['Boa noite! Quer levar dois e pagar um?', 'Parabéns, seu Mixomatic está a caminho!']); }
        if (num === '7007') return out('7007', ['Mande um SMS para 7007 e apareça na Vibe TV!']);
        if (!c) return out('', [], { fail: num.length < 8 ? 'Número incompleto' : 'Número não existe', delay: 2.4 });
        out(c.name, TALK[c.name]);
    }

    // ───────────── relógio interno ─────────────
    update(dt) {
        dt = clamp(dt, 0, 0.25);
        if (this.on) this.live(dt);
        const goal = this.on && this.lit > 0 ? 1 : 0, bl = this.backlight;
        this.backlight = Math.abs(goal - bl) < 0.01 ? goal : bl + (goal - bl) * (1 - Math.exp(-dt * (goal ? 14 : 5)));
        if (this.dirty) { this.dirty = false; this.acc = 0; this.lcd.clear(); if (this.on) this.top.draw(this.lcd); this.moving = true; }
        // Cristal: cada célula persegue o alvo com constante de ~45 ms (~20 ms nos jogos), daí o rastro suave.
        let changed = false;
        if (this.moving) {
            const k = 1 - Math.exp(-dt * (this.top.fps === 30 ? 48 : 22)), b = this.lcd.b, v = this.val;
            for (let i = 0; i < v.length; i++) { const d = b[i] - v[i]; if (d) { v[i] = Math.abs(d) < 0.06 ? b[i] : v[i] + d * k; changed = true; } }
            this.moving = changed;
        }
        if (!changed && this.backlight === this.shown) return false;
        this.shown = this.backlight; this.paint(); return true;
    }

    live(dt) {
        this.lit = Math.max(0, this.lit - dt); const s = this.top, busy = s instanceof Call;
        for (const q of this.queue) q.in -= dt;
        const due = busy ? -1 : this.queue.findIndex(q => q.in <= 0); if (due >= 0) { const [m] = this.queue.splice(due, 1); this.receive(m.from, m.text); }
        if (this.motherCall > 0 && (this.motherCall -= dt) <= 0) { if (s instanceof Idle && !s.num) this.incoming('Mãe', ['Filho, o jantar está pronto!', 'E desliga essa televisão que ninguém vê!']); else this.motherCall = 20; }
        if (this.alarm.on || this.snooze) {
            const now = hhmm(); if (now !== this.alarm.at) this.alarm.fired = '';
            if (this.snooze === now || this.alarm.on && now === this.alarm.at && this.alarm.fired !== now) { this.alarm.fired = now; this.snooze = null; if (!(this.top instanceof AlarmRing)) { this.hold(); this.hooks.ring?.('alarm'); this.push(new AlarmRing(this)); } }
        }
        if ((this.life += dt) > 6) { this.life = 0; this.signal = Math.random() < 0.7 ? 4 : 3; }
        this.top.tick?.(dt); this.acc += dt; if (this.top.fps && this.acc >= 1 / this.top.fps) this.dirty = true;
    }

    /** Fundos pré-pintados (luz apagada e acesa), já com a malha entre as células. */
    layers() {
        const mk = (c0, c1, gap) => {
            const c = document.createElement('canvas'); c.width = this.canvas.width; c.height = this.canvas.height;
            const g = c.getContext('2d'), gr = g.createLinearGradient(0, 0, c.width * 0.35, c.height); gr.addColorStop(0, c0); gr.addColorStop(1, c1); g.fillStyle = gr; g.fillRect(0, 0, c.width, c.height);
            g.fillStyle = gap; for (let x = 0; x < LW; x++) g.fillRect(x * CELL + CELL - 1, 0, 1, c.height); for (let y = 0; y < LH; y++) g.fillRect(0, y * CELL + CELL - 1, c.width, 1); return c;
        };
        this.off = mk('#a3ad94', '#8d987f', 'rgba(255,255,240,.10)'); this.lamp = mk('#bfe08f', '#a2cb74', 'rgba(255,255,220,.20)');
        const lg = this.lamp.getContext('2d'); // LEDs na borda de baixo
        for (const x of [90, 336, 582]) { const r = lg.createRadialGradient(x, 400, 10, x, 400, 260); r.addColorStop(0, 'rgba(240,255,170,.40)'); r.addColorStop(1, 'rgba(240,255,170,0)'); lg.fillStyle = r; lg.fillRect(0, 0, 672, 384); }
    }

    paint() {
        const g = this.g, v = this.val, n = v.length;
        g.globalAlpha = 1; g.drawImage(this.off, 0, 0); if (this.backlight > 0) { g.globalAlpha = this.backlight; g.drawImage(this.lamp, 0, 0); }
        // Sombra do cristal no fundo refletor e, por cima, o cristal; 5 tons bastam para o rastro.
        for (const [d, col, a] of [[2.5, '#3c4a32', 0.26], [0, '#1b2618', 0.9]]) {
            g.fillStyle = col;
            for (let lv = 1; lv <= 5; lv++) {
                let any = false; g.beginPath();
                for (let i = 0; i < n; i++) if (v[i] > 0.05 && Math.min(5, Math.ceil(v[i] * 5)) === lv) { any = true; g.rect((i % LW) * CELL + d, Math.floor(i / LW) * CELL + d, CELL - 1, CELL - 1); }
                if (any) { g.globalAlpha = a * lv / 5; g.fill(); }
            }
        }
        g.globalAlpha = 1;
    }
}
