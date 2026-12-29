// PULA ZECA
// · Três fases de plataforma: campo, caverna e castelo. Chegue à bandeira.
// · Corrida até 1,3 ponto por quadro (2,0 com B). O pulo sai a 3,75 e a gravidade é 0,19 com A preso e 0,42 solto:
//   um toque curto sobe pouco mais de 1 casa e meia, o longo mais de 4.
// · Tolerâncias que deixam o pulo justo: 6 quadros depois de sair da beirada e 7 antes de tocar o chão.
// · Pisar vale 100, 200, 400... sem tocar o chão. Moeda 50; a cada 30 moedas, uma vida. O tempo que sobra vale 5 por segundo.
// · O capacete aguenta uma batida e quebra tijolo. Passar do meio da fase guarda a posição.
import { figura, zeros } from '../visor.js?v=1';

const C = 8, L = 17, TOPO = 8;
const MODOS = { easy: { vidas: 5, capacete: true, lento: .8 }, normal: { vidas: 3, capacete: false, lento: 1 } };

const CORPO = `
..333333..
.32222223.
.333333333
.30030300.
.30030300.
.33000003.
..333333..
.32211223.
3032222303
.33111133.
..311113..`;
const ZECA = {
    parado: figura(CORPO + ' ..333333.. ..33..33.. .333..333.'),
    a: figura(CORPO + ' ..333333.. .33...33.. 333....333'),
    b: figura(CORPO + ' ..333333.. ...3333... ...33333..'),
    pulo: figura(CORPO.replace('3032222303', '30.2222.03') + ' .33333333. 333...333. 33.....33.')
};
const CAPACETE = figura('...3333... ..300003.. .30033003. 3333333333');
const SERES = {
    l: { f: ['....333..... ...32223.... ..3211223..3 ..3212123.33 ..3221223303 3333333330.3 300000000003 333333333333', '....333..... ...32223.... ..3211223... ..3212123..3 ..322122333. .33333333003 300000000003 .3333333333.'].map(figura), v: .28 },
    s: { f: ['.33......33. 3003333330.3 303.3333.303 .3333333333. 333333333333 330000000033 .3333333333. .33.3333.33. 333.3..3.333'].map(figura), v: .7 },
    m: { f: ['3..........3 33..3..3..33 333.3333.333 333330033333 .3333333333. ...333333... ....3..3....', '............ ....3..3.... ....3333.... ...300333... .3333333333. 333.3333.333 33...33...33'].map(figura), v: .5 },
    e: { f: ['..3..3..3.. .33.333.33. .333333333. 33333333333 33003333003 33033333033 33333333333 .33.....33.', '..3..3..3.. .33.333.33. .333333333. 33333333333 33003333003 33033333033 33333333333 ..33...33..'].map(figura), v: .35 }
};
const MOEDA = ['.3333. 311113 311133 311133 311133 .3333.', '..33.. .3113. .3133. .3133. .3133. ..33..', '..33.. ..33.. ..33.. ..33.. ..33.. ..33..'].map(figura);

function fase(nome, larg, tema, monta) {
    const m = Array.from({ length: L }, () => new Array(larg).fill('.')), seres = [], plats = [];
    const p = (x, y, c) => { if (m[y] && x >= 0 && x < larg) m[y][x] = c; };
    const caixa = (a, b, y0, y1, c) => { for (let y = y0; y <= y1; y++) for (let x = a; x <= b; x++) p(x, y, c); };
    monta({
        chao: (a, b, y = 15) => caixa(a, b, y, L - 1, '#'),
        caixa,
        bloco: (x, y, s) => [...s].forEach((c, i) => { if (c !== '.') p(x + i, y, c); }),
        tronco: (x, h, y = 15) => caixa(x, x + 1, y - h, y - 1, 'C'),
        escada: (x, n, y = 15) => { for (let i = 0; i < n; i++) caixa(x + i, x + i, y - i - 1, y - 1, 'C'); },
        ser: (t, x, y = 15) => seres.push({ t, x: x * C, y: y * C }),
        plat: (x, y, w, dx, dy, t = 200) => plats.push({ x0: x * C, y0: y * C, w: w * C, dx: dx * C, dy: dy * C, t })
    });
    return { nome, larg, tema, m, seres, plats };
}

export const FASES = [
    fase('CAMPO', 178, 0, k => {
        k.chao(0, 33); k.bloco(12, 11, '?'); k.bloco(18, 11, 'B?B?B'); k.bloco(20, 7, 'H'); k.bloco(26, 13, 'ooo'); k.ser('l', 24); k.ser('l', 30);
        k.bloco(34, 11, 'oo'); k.chao(36, 58); k.tronco(41, 2); k.tronco(49, 3); k.ser('l', 45); k.ser('s', 54); k.bloco(43, 10, 'ooooo');
        k.bloco(59, 12, '===='); k.bloco(60, 10, 'oo'); k.chao(63, 78, 13); k.bloco(67, 9, '?B?'); k.ser('l', 72, 13); k.ser('l', 76, 13);
        k.chao(79, 95); k.bloco(83, 11, 'BBHBB'); k.bloco(83, 7, 'ooooo'); k.ser('s', 88); k.ser('e', 93);
        k.bloco(97, 13, '=='); k.bloco(100, 11, '==='); k.bloco(104, 9, '==='); k.bloco(100, 9, 'ooo'); k.bloco(104, 7, 'ooo');
        k.chao(108, 128); k.tronco(113, 2); k.ser('l', 117); k.ser('l', 120); k.bloco(117, 11, '?B?B?'); k.bloco(125, 14, 'M'); k.bloco(124, 6, 'ooo');
        k.chao(131, 146, 12); k.ser('s', 137, 12); k.ser('e', 143, 12); k.bloco(135, 8, 'B?B'); k.chao(147, 177); k.bloco(150, 13, 'oooo'); k.ser('l', 153);
        k.escada(158, 4); k.bloco(171, 7, 'F');
    }),
    fase('CAVERNA', 186, 1, k => {
        k.caixa(0, 185, 0, 0, '#'); k.caixa(12, 40, 1, 1, '#'); k.caixa(70, 120, 1, 2, '#');
        k.chao(0, 22); k.bloco(9, 11, '?H?'); k.ser('m', 17, 8); k.bloco(23, 13, 'oo'); k.chao(25, 40, 14); k.tronco(30, 2, 14); k.ser('e', 35, 14); k.ser('l', 38, 14);
        k.plat(42, 13, 3, 5, 0, 240); k.bloco(43, 10, 'ooooo'); k.chao(51, 66); k.bloco(54, 11, 'BBBB'); k.bloco(54, 10, 'oooo'); k.ser('s', 60); k.ser('m', 63, 9);
        k.bloco(64, 14, '^^'); k.chao(67, 82, 13); k.ser('l', 72, 13); k.ser('l', 78, 13); k.bloco(73, 9, 'B?B?B');
        k.plat(84, 12, 3, 0, -4, 220); k.chao(88, 96, 9); k.bloco(90, 7, 'ooooo'); k.ser('e', 93, 9); k.chao(97, 116); k.bloco(101, 14, '^^^'); k.bloco(101, 11, '==='); k.bloco(101, 9, 'ooo');
        k.ser('m', 108, 9); k.ser('l', 112); k.bloco(110, 11, 'BHB');
        k.bloco(118, 13, '=='); k.plat(121, 12, 3, 6, 0, 260); k.bloco(123, 8, 'oooo'); k.chao(131, 150); k.tronco(135, 3); k.ser('s', 140); k.ser('s', 146); k.bloco(141, 11, '??');
        k.bloco(152, 12, '=='); k.bloco(155, 10, '=='); k.bloco(158, 12, '=='); k.bloco(155, 8, 'oo'); k.chao(161, 185); k.ser('e', 166); k.bloco(163, 13, 'ooo'); k.escada(170, 3); k.bloco(180, 7, 'F');
    }),
    fase('CASTELO', 200, 2, k => {
        k.chao(0, 18); k.bloco(8, 11, 'BHB'); k.ser('e', 15); k.bloco(19, 16, '^^^^'); k.bloco(20, 13, '=='); k.chao(23, 38, 13); k.ser('l', 28, 13); k.ser('s', 34, 13); k.bloco(29, 9, '?B?');
        k.plat(40, 12, 3, 5, 0, 230); k.plat(50, 12, 3, 0, -4, 220); k.bloco(50, 5, 'ooo'); k.chao(54, 70, 10); k.ser('m', 60, 5); k.ser('e', 65, 10); k.bloco(57, 6, 'B?B');
        k.chao(71, 86); k.bloco(75, 14, '^^'); k.bloco(80, 14, '^^'); k.bloco(77, 11, 'ooo'); k.ser('m', 84, 9); k.tronco(85, 2);
        k.bloco(88, 12, '=='); k.bloco(91, 10, '=='); k.bloco(94, 8, '=='); k.bloco(91, 8, 'oo'); k.bloco(94, 6, 'oo'); k.chao(98, 112, 11); k.ser('s', 103, 11); k.ser('l', 108, 11); k.bloco(104, 7, 'BHB');
        k.chao(113, 130); k.bloco(117, 14, '^^^'); k.bloco(117, 11, '==='); k.ser('e', 124); k.ser('e', 128); k.bloco(122, 11, '?B?B');
        k.plat(132, 13, 3, 4, 0, 200); k.plat(141, 11, 3, 4, 0, 210); k.bloco(136, 9, 'oooooooo'); k.chao(150, 168, 13); k.bloco(155, 12, '^^'); k.ser('m', 158, 8); k.ser('s', 163, 13); k.bloco(159, 9, '???');
        k.chao(169, 199); k.ser('l', 173); k.ser('e', 178); k.escada(182, 5); k.bloco(194, 7, 'F');
    })
];
const SOLIDO = new Set(['#', 'B', '?', 'H', 'U', 'C', 'M']);

function cria(gb, modo, primeira = 0) {
    const M = MODOS[modo];
    const jogo = { pontos: 0, fim: null };
    let n = primeira, vidas = M.vidas, moedas = 0, capacete = M.capacete, marco = 0, mapa, seres, plats, z, cam = 0, tempo, voando = [], estado = 'entra', conta = 0, t = 0;

    const c = (x, y) => y < 0 ? '.' : y >= L ? '.' : x < 0 || x >= mapa[0].length ? '#' : mapa[y][x];
    const cheio = (x, y) => SOLIDO.has(c(x, y));

    function abre(meio = 0) {
        const f = FASES[n];
        mapa = f.m.map(l => l.slice());
        seres = f.seres.map(s => ({ ...s, x: s.x, y: s.y - SERES[s.t].f[0].h, y0: s.y, vx: -SERES[s.t].v * M.lento, vy: 0, h: SERES[s.t].f[0].h, w: 11, vivo: true, acordado: false }));
        plats = f.plats.map(p => ({ ...p, x: p.x0, y: p.y0 }));
        let x = meio || 3 * C, y = 0;
        while (!cheio(Math.floor(x / C), y) && y < L - 1) y++;
        z = { x, y: y * C - 14, vx: 0, vy: 0, chao: true, desde: 0, cedo: 99, dir: 1, anda: 0, imune: 0, serie: 0, plat: null };
        cam = Math.max(0, x - 60);
        tempo = 200 * 60;
        voando = [];
        estado = 'entra';
        conta = 70;
        jogo.mundo = { z, mapa, seres, plats, fase: n, larg: f.larg };
    }

    function ganhaMoeda(x, y) {
        jogo.pontos += 50;
        if (++moedas % 30 === 0) { vidas++; gb.som('nivel'); } else gb.som('moeda');
        voando.push({ x, y, vy: -1.6, t: 22, moeda: true });
    }

    function cabecada(x, y) {
        const b = c(x, y);
        if (b === '?') { mapa[y][x] = 'U'; ganhaMoeda(x * C + 1, y * C - 6); }
        else if (b === 'H') { mapa[y][x] = 'U'; seres.push({ t: 'item', x: x * C - 1, y: y * C - 6, vx: .45, vy: -1.5, h: 4, w: 10, vivo: true, acordado: true }); gb.som('forca'); }
        else if (b === 'B' && capacete) {
            mapa[y][x] = '.';
            jogo.pontos += 10;
            gb.som('explode');
            for (const i of [-1, 1]) for (const j of [-2.4, -1.5]) voando.push({ x: x * C + 3, y: y * C + 3, vx: i * .7, vy: j, t: 34 });
        } else gb.som('rebate');
        for (const s of seres) if (s.vivo && s.t !== 'item' && s.t !== 'm' && Math.abs(s.x + 5 - x * C - 4) < 9 && Math.abs(s.y + s.h - y * C) < 3) derruba(s, 100);
    }

    function derruba(s, p) {
        s.vivo = false;
        jogo.pontos += p;
        voando.push({ x: s.x, y: s.y, vy: -1.4, vx: 0, t: 40, ser: s.t, p });
    }

    function apanha() {
        if (z.imune) return;
        if (capacete) { capacete = false; z.imune = 100; gb.som('bate'); gb.vibra(30); return; }
        morre();
    }
    function morre() {
        if (estado !== 'joga') return;
        estado = 'morre';
        conta = 90;
        z.vy = -3.4;
        vidas--;
        gb.som('perde');
        gb.vibra([40, 40, 80]);
    }

    /** Move um corpo pelo mapa, um eixo por vez. Devolve em que ele bateu. */
    function move(o, w, h, unico) {
        const r = { lado: false, chao: false, teto: false };
        o.x += o.vx;
        let a = Math.floor((o.vx > 0 ? o.x + w : o.x) / C);
        for (let y = Math.floor((o.y + 1) / C); y <= Math.floor((o.y + h - 1) / C); y++) if (cheio(a, y)) { o.x = o.vx > 0 ? a * C - w - .01 : (a + 1) * C; r.lado = true; break; }
        const antes = o.y + h;
        o.y += o.vy;
        const x0 = Math.floor((o.x + 1) / C), x1 = Math.floor((o.x + w - 1) / C);
        if (o.vy >= 0) {
            const y = Math.floor((o.y + h) / C);
            for (let x = x0; x <= x1; x++) if (cheio(x, y) || (c(x, y) === '=' && antes <= y * C + .5)) { o.y = y * C - h; r.chao = c(x, y); if (r.chao === 'M') break; }
        } else if (unico) {
            const y = Math.floor(o.y / C);
            // Encosta a cabeça no bloco mais centrado.
            const xs = []; for (let x = x0; x <= x1; x++) if (cheio(x, y)) xs.push(x);
            if (xs.length) { o.y = (y + 1) * C; r.teto = xs.sort((a, b) => Math.abs(a * C + 4 - o.x - w / 2) - Math.abs(b * C + 4 - o.x - w / 2))[0] + 1; r.ty = y; }
        }
        return r;
    }

    function moveSer(s) {
        if (!s.acordado) { if (s.x < cam + 176) s.acordado = true; else return; }
        if (s.t === 'm') { s.x += s.vx; s.y = s.y0 - 8 + Math.sin((s.x + s.y0) / 14) * 12; if (s.x < cam - 40) s.vivo = false; return; }
        s.vy = Math.min(3, s.vy + .2);
        if (s.t === 's') { if (s.chao) { s.vx = 0; s.espera = (s.espera || 0) + 1; if (s.espera > 55) { s.espera = 0; s.vy = -2.7; s.vx = (z.x < s.x ? -1 : 1) * SERES.s.v * M.lento; } } }
        const vx = s.vx, r = move(s, s.w, s.h);
        s.chao = !!r.chao;
        if (r.chao) {
            s.vy = 0;
            // Na beirada, dá meia-volta em vez de cair.
            const f = Math.floor((vx > 0 ? s.x + s.w : s.x) / C), y = Math.floor((s.y + s.h + 2) / C);
            if (s.t !== 's' && s.t !== 'item' && !cheio(f, y) && c(f, y) !== '=') s.vx = -vx;
        }
        if (r.lado) s.vx = -vx;
        if (s.y > L * C) s.vivo = false;
    }

    jogo.aperta = b => { if (b === 'a' || b === 'up') z.cedo = 0; };
    jogo.solta = () => {};
    jogo.passo = () => {
        t++;
        voando = voando.filter(v => { v.x += v.vx || 0; v.y += v.vy; v.vy += .16; return --v.t; });
        if (estado === 'entra') { if (!--conta) estado = 'joga'; return; }
        if (estado === 'morre') {
            if (conta < 78) { z.vy += .17; z.y += z.vy; }
            if (!--conta) { if (!vidas) jogo.fim = { nota: `FASE ${n + 1}` }; else { capacete = M.capacete; abre(marco); } }
            return;
        }
        if (estado === 'venceu') {
            if (z.y < 15 * C - 14 && conta > 130) z.y += 1.2;
            else if (conta < 120) { z.x += 1; z.anda++; z.dir = 1; }
            if (tempo > 60 && conta < 150) { tempo -= 180; jogo.pontos += 15; if (conta % 4 === 0) gb.som('cursor'); }
            if (!--conta) {
                n++; marco = 0;
                if (n === FASES.length) { n--; jogo.fim = { vitoria: true, nota: `${moedas} MOEDAS` }; return; }
                gb.anuncia(`Fase ${n + 1}.`);
                abre();
            }
            return;
        }
        if (modo === 'normal' && !--tempo) return morre();
        if (modo === 'easy' && tempo > 60) tempo--;

        const lado = (gb.tem('right') ? 1 : 0) - (gb.tem('left') ? 1 : 0), max = gb.tem('b') ? 2 : 1.3;
        if (lado) {
            z.dir = lado;
            z.vx += lado * (Math.sign(z.vx) === -lado ? .16 : .075);
            if (Math.abs(z.vx) > max) z.vx = Math.sign(z.vx) * Math.max(max, Math.abs(z.vx) - .08);
        } else z.vx = Math.abs(z.vx) < .1 ? 0 : z.vx - Math.sign(z.vx) * (z.chao ? .1 : .03);
        if (z.chao) z.desde = 0; else z.desde++;
        z.cedo++;
        const sobe = gb.tem('a') || gb.tem('up');
        if (z.cedo < 7 && z.desde < 6) { z.vy = -3.75; z.desde = 99; z.cedo = 99; z.chao = false; z.plat = null; gb.som('pulo'); }
        z.vy = Math.min(3.6, z.vy + (z.vy < 0 && sobe ? .19 : z.vy < 0 && !z.mola ? .42 : .24));
        if (z.vy >= 0) z.mola = false;

        for (const p of plats) {
            const k = (1 - Math.cos(t / p.t * Math.PI * 2)) / 2, x = p.x0 + p.dx * k, y = p.y0 + p.dy * k;
            if (z.plat === p) { z.x += x - p.x; z.y += y - p.y; }
            p.x = x; p.y = y;
        }
        const pe = z.y + 14, r = move(z, 8, 14, true);
        z.chao = false;
        z.plat = null;
        if (r.lado) z.vx = 0;
        if (r.teto) { z.vy = .4; cabecada(r.teto - 1, r.ty); }
        if (r.chao) {
            z.vy = 0; z.chao = true; z.serie = 0;
            if (r.chao === 'M') { z.vy = -5.4; z.chao = false; z.desde = 99; z.mola = true; gb.som('mola'); }
        } else if (z.vy >= 0) for (const p of plats) if (pe <= p.y + 3 && z.y + 14 >= p.y && z.x + 7 > p.x && z.x + 1 < p.x + p.w) { z.y = p.y - 14; z.vy = 0; z.chao = true; z.serie = 0; z.plat = p; break; }
        if (z.x < cam) { z.x = cam; z.vx = Math.max(0, z.vx); }
        if (z.chao && Math.abs(z.vx) > .15) z.anda += Math.abs(z.vx); else if (z.chao) z.anda = 0;
        if (z.imune) z.imune--;
        if (z.y > L * C + 10) { capacete = false; return morre(); }

        for (let y = Math.floor(z.y / C); y <= Math.floor((z.y + 13) / C); y++) for (let x = Math.floor((z.x + 1) / C); x <= Math.floor((z.x + 7) / C); x++) {
            const q = c(x, y);
            if (q === 'o') { mapa[y][x] = '.'; ganhaMoeda(x * C + 1, y * C - 4); }
            else if (q === '^' && z.y + 14 > y * C + 3) return apanha();
            else if (q === 'F') return chega();
        }
        if (mapa.some((l, y) => l[Math.floor((z.x + 4) / C)] === 'F')) return chega();
        if (!marco && z.x > mapa[0].length * C / 2 && z.chao && !z.plat && cheio(Math.floor((z.x + 4) / C), Math.floor((z.y + 15) / C))) { marco = z.x; }

        for (const s of seres) {
            if (!s.vivo) continue;
            moveSer(s);
            if (!s.acordado || z.x + 7 < s.x + 1 || z.x + 1 > s.x + s.w - 1 || z.y + 14 < s.y + 1 || z.y > s.y + s.h - 1) continue;
            if (s.t === 'item') { s.vivo = false; if (capacete) jogo.pontos += 500; capacete = true; gb.som('item'); continue; }
            if (s.t !== 'e' && z.vy > 0 && pe < s.y + 6) {
                derruba(s, 100 << Math.min(z.serie++, 4));
                z.vy = sobe ? -3.5 : -2.3;
                z.y = s.y - 14;
                gb.som('pisa');
                gb.vibra(12);
            } else apanha();
        }
        seres = seres.filter(s => s.vivo);
        jogo.mundo.seres = seres;
        cam += (Math.max(cam, Math.min(mapa[0].length * C - 160, z.x - 62 + z.vx * 8)) - cam) * .12;
    };

    function chega() {
        estado = 'venceu';
        conta = 200;
        jogo.pontos += 100 + Math.max(0, Math.round((14 * C - z.y) / C)) * 50;
        z.vx = 0;
        gb.som('vitoria');
    }

    function tijolo(v, q, x, y, a, b, tema) {
        if (q === '#') {
            const topo = c(a, b - 1) !== '#';
            v.rect(x, y, C, C, tema === 0 ? 1 : 2);
            if (tema === 2) { v.rect(x, y + 7, C, 1, 3); v.rect(x + (b & 1 ? 1 : 5), y, 1, C, 3); }
            else { v.ponto(x + (a * 3 + b) % 7, y + 3, 3); v.ponto(x + (a * 5 + b * 3) % 7, y + 6, tema ? 3 : 2); }
            if (topo) { v.rect(x, y, C, 1, 3); if (tema !== 2) { v.rect(x, y + 1, C, 2, tema ? 1 : 2); for (let i = 0; i < C; i += 2) v.ponto(x + i, y + 3, tema ? 1 : 2); } else v.rect(x, y + 1, C, 1, 0); }
            if (c(a - 1, b) !== '#') v.rect(x, y, 1, C, 3);
            if (c(a + 1, b) !== '#') v.rect(x + 7, y, 1, C, 3);
        } else if (q === 'B') { v.rect(x, y, C, C, 3); v.rect(x + 1, y, 6, 3, 1); v.rect(x, y + 4, 3, 3, 1); v.rect(x + 4, y + 4, 4, 3, 1); }
        else if (q === '?' || q === 'H') { v.rect(x, y, C, C, 3); v.rect(x + 1, y + 1, 6, 6, t >> 4 & 3 ? 0 : 1); v.rect(x + 3, y + 2, 2, 1, 3); v.rect(x + 4, y + 3, 1, 1, 3); v.rect(x + 3, y + 5, 1, 1, 3); }
        else if (q === 'U') { v.rect(x, y, C, C, 3); v.rect(x + 1, y + 1, 6, 6, 2); }
        else if (q === 'C') { v.rect(x, y, C, C, 3); v.rect(x + 1, y + 1, 6, 6, 1); v.rect(x + 1, y + 1, 5, 1, 0); v.rect(x + 1, y + 1, 1, 5, 0); v.rect(x + 5, y + 3, 1, 4, 2); }
        else if (q === '=') { v.rect(x, y, C, 4, 3); v.rect(x, y + 1, C, 1, 0); v.rect(x + 1, y + 4, 1, 2, 2); }
        else if (q === '^') for (const i of [0, 4]) { v.rect(x + i + 1, y + 1, 1, 7, 3); v.rect(x + i, y + 5, 3, 3, 3); }
        else if (q === 'M') { v.rect(x, y, C, 2, 3); v.rect(x + 1, y + 3, 6, 1, 3); v.rect(x + 1, y + 5, 6, 1, 3); v.rect(x, y + 7, C, 1, 3); }
        else if (q === 'o') v.figura(MOEDA[[0, 1, 2, 1][t >> 3 & 3]], x + 1, y + 1);
        else if (q === 'F') { v.rect(x + 3, y, 2, 8 * C, 3); v.disco(x + 3, y - 2, 2, 3); const o = t >> 3 & 1; v.rect(x + 5, y + 2, 12, 8, 3); v.rect(x + 6, y + 3 + o, 10, 5, 0); v.rect(x + 8, y + 4 + o, 4, 3, 2); }
    }

    function fundo(v, tema, cx) {
        v.limpa(0);
        if (tema === 0) {
            for (let i = -1; i < 5; i++) { const x = i * 56 - cx * .15 % 56; v.rect(x + 8, 24 + i % 2 * 10, 22, 5, 1); v.rect(x + 13, 20 + i % 2 * 10, 11, 5, 1); }
            for (let i = -1; i < 5; i++) { const x = Math.round(i * 60 - cx * .35 % 60) + 24; for (let j = 0; j < 34; j++) v.rect(x - j * .8, 144 - 58 + j, j * 1.6, 1, 1); }
        } else if (tema === 1) for (let i = -1; i < 14; i++) {
            const k = i + Math.floor(cx * .4 / 14), x = Math.round(i * 14 - cx * .4 % 14), h = 10 + (k * 37 % 5 + 5) % 5 * 5;
            for (let j = 0; j < h; j++) v.rect(x + 7 - (h - j) / 5, TOPO + 8 + j, (h - j) / 2.5, 1, 1);
        } else {
            v.disco(124, 34, 11, 1); v.disco(120, 31, 10, 0);
            for (let i = -1; i < 5; i++) { const x = Math.round(i * 48 - cx * .3 % 48); v.rect(x, 74, 22, 70, 1); for (const j of [0, 8, 16]) v.rect(x + j, 69, 6, 6, 1); v.rect(x + 9, 82, 4, 8, 0); v.rect(x + 22, 92, 26, 52, 1); }
        }
    }

    jogo.desenha = v => {
        const cx = Math.round(cam), tema = FASES[n].tema;
        fundo(v, tema, cx);
        const y0 = TOPO;
        for (let b = 0; b < L; b++) for (let a = cx >> 3; a <= (cx + 160) >> 3; a++) { const q = c(a, b); if (q !== '.') tijolo(v, q, a * C - cx, y0 + b * C, a, b, tema); }
        for (const p of plats) { const x = p.x - cx, y = y0 + p.y; v.rect(x, y, p.w, 5, 3); v.rect(x + 1, y + 1, p.w - 2, 2, 0); for (let i = 3; i < p.w; i += 6) v.ponto(x + i, y + 3, 1); }
        for (const s of seres) {
            if (s.x > cx + 176) continue;
            if (s.t === 'item') { v.figura(CAPACETE, s.x - cx, y0 + s.y); continue; }
            const q = SERES[s.t].f;
            v.figura(q[(t >> 3) % q.length], s.x - cx, y0 + s.y, { inverte: s.t === 's' ? z.x < s.x : s.vx < 0 });
        }
        for (const o of voando) {
            if (o.moeda) v.figura(MOEDA[t >> 2 & 1], o.x - cx, y0 + o.y);
            else if (o.ser) { v.figura(SERES[o.ser].f[0], o.x - cx, y0 + o.y, { vira: true }); v.texto(o.p, o.x - cx - 4, y0 + o.y - 14 - (40 - o.t) / 3); }
            else v.rect(o.x - cx, y0 + o.y, 3, 3, 3);
        }
        if (!(z.imune & 4)) {
            const f = estado === 'morre' || (!z.chao && estado === 'joga') ? ZECA.pulo : z.anda ? [ZECA.a, ZECA.parado, ZECA.b, ZECA.parado][Math.floor(z.anda / 6) & 3] : ZECA.parado;
            v.figura(f, z.x - cx - 1, y0 + z.y, { inverte: z.dir < 0, vira: estado === 'morre' && conta < 60 });
            if (capacete) v.figura(CAPACETE, z.x - cx - 1, y0 + z.y - 1);
        }
        v.rect(0, 0, 160, TOPO, 3);
        v.texto(zeros(jogo.pontos, 6), 1, 1, 0);
        v.figura(MOEDA[0], 57, 1, { cor: 0 }); v.texto(zeros(moedas, 2), 64, 1, 0);
        v.figura(ZECA.parado, 88, 1, { cor: 0 }); v.rect(88, 8, 10, 7, 0); v.rect(86, 0, 14, 8, 3); v.texto(`×${vidas}`, 84, 1, 0);
        v.direita(Math.max(0, Math.ceil(tempo / 60)), 159, 1, 0);
        if (estado === 'entra') { v.janela(24, 50, 112, 34); v.centro(`FASE ${n + 1}`, 57); v.centro(FASES[n].nome, 70, 2); }
    };
    abre();
    return jogo;
}

export default {
    id: 'zeca', titulo: 'PULA ZECA', nome: 'Pula Zeca', recorde: 'game-boy:zeca',
    texto: 'Corra, pule e chegue à bandeira no campo, na caverna e no castelo.',
    comandos: [['◀ ▶', 'andar'], ['A', 'pular (segure para ir mais alto)'], ['B', 'correr']],
    modos: [{ id: 'easy', nome: 'FÁCIL', texto: 'Cinco vidas, capacete e sem relógio' }, { id: 'normal', nome: 'NORMAL', texto: 'Três vidas contra o relógio' }],
    musica: {
        bpm: 156, vozes: [
            { ganho: .03, corta: .6, notas: 'G4:2 C5:2 E5:2 G5:2 E5:2 C5:2 D5:2 E5:2 F5:2 D5:2 B4:2 G4:2 A4:2 B4:2 C5:4 G4:2 C5:2 E5:2 G5:2 A5:2 G5:2 E5:2 C5:2 D5:2 E5:2 F5:2 E5:2 D5:4 R:4 A4:2 C5:2 F5:2 A5:2 G5:2 F5:2 E5:2 C5:2 D5:2 B4:2 G4:2 B4:2 C5:2 E5:2 G5:4 A5:2 F5:2 D5:2 F5:2 E5:2 C5:2 A4:2 C5:2 D5:2 G4:2 B4:2 D5:2 C5:4 R:4' },
            { tipo: 'triangle', ganho: .085, corta: .55, notas: 'C3:2 G3:2 C3:2 G3:2 C3:2 G3:2 C3:2 G3:2 G2:2 D3:2 G2:2 D3:2 F2:2 G2:2 C3:4 C3:2 G3:2 C3:2 G3:2 A2:2 E3:2 A2:2 E3:2 D3:2 A3:2 D3:2 A3:2 G2:4 G2:4 F2:2 C3:2 F2:2 C3:2 C3:2 G3:2 C3:2 G3:2 G2:2 D3:2 G2:2 D3:2 C3:2 G2:2 C3:4 D3:2 A3:2 D3:2 A3:2 A2:2 E3:2 A2:2 E3:2 G2:2 D3:2 G2:2 D3:2 C3:4 C3:4' }
        ]
    },
    capa(v, t) {
        for (let i = 0; i < 4; i++) { const x = (i * 52 + 200 - t * .3 % 208) % 208 - 30; v.rect(x, 44 + i % 2 * 8, 24, 5, 1); v.rect(x + 5, 40 + i % 2 * 8, 12, 5, 1); }
        for (const x of [30, 118]) for (let j = 0; j < 36; j++) v.rect(x - j, 58 + j, j * 2, 1, 1);
        v.letreiro('PULA ZECA', 12, 3, 1);
        v.rect(0, 92, 160, 12, 2); v.rect(0, 92, 160, 1, 3); for (let i = 0; i < 160; i += 4) v.ponto(i, 94, 0);
        const s = t % 70 / 70, y = 64 - Math.sin(s * Math.PI) * 24;
        v.escala(s > 0 ? ZECA.pulo : ZECA.parado, 68, y, 20, 28);
        const x = 160 - t * .4 % 190; v.figura(SERES.l.f[t >> 3 & 1], x, 84);
        v.figura(MOEDA[[0, 1, 2, 1][t >> 3 & 3]], 100, 44); v.figura(MOEDA[[0, 1, 2, 1][t >> 3 & 3]], 112, 50);
    },
    cria
};
