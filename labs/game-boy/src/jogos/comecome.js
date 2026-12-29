// COME-COME
// · Limpe o labirinto. Pastilha vale 10, a grande 50 e assusta os fantasmas; cada fantasma comido na mesma fuga vale
//   200, 400, 800 e 1600. A fruta aparece duas vezes por fase e vale 100 × fase (até 500).
// · Cada fantasma escolhe, em toda casa, a saída que mais o aproxima do seu alvo, sem dar meia-volta:
//   0 persegue a sua casa, 1 mira 4 casas à sua frente, 2 mira o ponto oposto ao fantasma 0, 3 persegue de longe e foge de perto.
// · Eles alternam 7 s de ronda (cada um no seu canto) com 20 s de caça.
import { figura, zeros } from '../visor.js?v=1';

const C = 8, X0 = 4, Y0 = 8, COLS = 19;
const MEIO = `
##########
#........#
#o##.###.#
#.........
#.##.#.###
#....#...#
####.###.#
   #.#    
####.# ##-
    .  #  
####.# ###
   #.#    
####.# ###
#........#
#o##.###.#
#.........
##########`.slice(1).split('\n');
export const MAPA = MEIO.map(l => l + [...l.slice(0, 9)].reverse().join(''));
const LINHAS = MAPA.length;
const MODOS = { easy: { n: 3, v: .72, eu: 1.02, medo: 480, vidas: 4 }, normal: { n: 4, v: .92, eu: 1.05, medo: 330, vidas: 3 } };
const DIR = { right: [1, 0], down: [0, 1], left: [-1, 0], up: [0, -1] };
const CANTOS = [[17, 1], [1, 1], [17, 15], [1, 15]];
const FANT = ['...3333... ..333333.. .33333333. .33003300. .33013301. .33333333. .33333333. .33333333. .33333333. .33.33.33.', '...3333... ..333333.. .33333333. .33003300. .33013301. .33333333. .33333333. .33333333. .33333333. .3.33.33.3'].map(figura);
const ASSUST = figura('...3333... ..300003.. .30000003. .30300303. .30000003. .30000003. .30303003. .33030303. .30000003. .33.33.33.');
const OLHOS = figura('.......... .......... .......... ..00.00... ..03.03... ..........');
const FRUTA = figura('.....3.. ...33... ..3.3... .3...3.. 333.333. 31333133 33333333 .33..33.');

const muro = (x, y) => { const c = MAPA[y]?.[(x + COLS) % COLS]; return c === undefined || c === '#' || c === '-'; };

function cria(gb, modo) {
    const M = MODOS[modo];
    const jogo = { pontos: 0, fim: null };
    let fase = 1, vidas = M.vidas, past, restam, eu, fant, medo = 0, serie = 0, relogio = 0, espera = 110, morrendo = 0, limpou = 0, fruta = 0, comidas = 0, textos = [], para = 0;

    function enche() {
        past = MAPA.map(l => [...l].map(c => c === '.' ? 1 : c === 'o' ? 2 : 0));
        restam = past.flat().filter(Boolean).length;
        comidas = fruta = 0;
        poe();
    }
    function poe() {
        eu = { x: 9 * C, y: 15 * C, d: 'left', quer: 'left', anda: false, a: 0 };
        fant = Array.from({ length: M.n }, (_, i) => ({ i, x: (i ? 8 + (i - 1) : 9) * C, y: (i ? 9 : 7) * C, d: i ? 'up' : 'left', sai: i * 150, morto: false, medo: false }));
        medo = relogio = 0;
        espera = 110;
    }
    const centrado = o => Math.abs(o.x - Math.round(o.x / C) * C) < .01 && Math.abs(o.y - Math.round(o.y / C) * C) < .01;
    const casa = o => [Math.round(o.x / C), Math.round(o.y / C)];

    /** Anda `v` pontos parando em cada centro de casa, onde `decide` pode trocar a direção. */
    function anda(o, v, decide) {
        while (v > 0) {
            if (centrado(o)) { o.x = Math.round(o.x / C) * C; o.y = Math.round(o.y / C) * C; if (!decide(o)) return false; }
            const [dx, dy] = DIR[o.d], p = dx ? o.x : o.y, s = dx + dy;
            const alvo = s > 0 ? (Math.floor(p / C + 1e-6) + 1) * C : (Math.ceil(p / C - 1e-6) - 1) * C;
            const passo = Math.min(v, Math.abs(alvo - p));
            o.x += dx * passo; o.y += dy * passo; v -= passo;
            if (Math.abs(alvo - (dx ? o.x : o.y)) < 1e-6) { if (dx) o.x = alvo; else o.y = alvo; }
            if (o.x < -C) o.x += (COLS + 1) * C; else if (o.x > COLS * C) o.x -= (COLS + 1) * C;
        }
        return true;
    }

    function alvo(f) {
        const [ex, ey] = casa(eu), [dx, dy] = DIR[eu.d], [fx, fy] = casa(f);
        if (f.morto) return [9, 7];
        const t = relogio % 1620;
        if (t < 420) return CANTOS[f.i];
        if (f.i === 1) return [ex + dx * 4, ey + dy * 4];
        if (f.i === 2) { const [bx, by] = casa(fant[0]); return [2 * (ex + dx * 2) - bx, 2 * (ey + dy * 2) - by]; }
        if (f.i === 3 && Math.hypot(fx - ex, fy - ey) < 6) return CANTOS[3];
        return [ex, ey];
    }
    function pensa(f) {
        const [x, y] = casa(f), volta = { left: 'right', right: 'left', up: 'down', down: 'up' }[f.d];
        if (f.morto && x === 9 && y === 7) { f.morto = f.medo = false; f.sai = 40; f.x = 9 * C; f.y = 9 * C; f.d = 'up'; return false; }
        const saidas = Object.keys(DIR).filter(d => d !== volta && !muro(x + DIR[d][0], y + DIR[d][1]));
        if (!saidas.length) { f.d = volta; return true; }
        if (f.medo && !f.morto) f.d = saidas[gb.dado(saidas.length)];
        else {
            const [ax, ay] = alvo(f), dist = d => (x + DIR[d][0] - ax) ** 2 + (y + DIR[d][1] - ay) ** 2;
            f.d = saidas.reduce((a, b) => dist(b) < dist(a) ? b : a);
        }
        return true;
    }

    function come() {
        const [x, y] = casa(eu), p = past[y]?.[x];
        if (p && Math.hypot(eu.x - x * C, eu.y - y * C) < 4) {
            past[y][x] = 0;
            restam--;
            comidas++;
            jogo.pontos += p === 2 ? 50 : 10;
            gb.som('ponto', comidas & 1);
            if (p === 2) { medo = Math.max(90, M.medo - fase * 24); serie = 0; gb.som('forca'); for (const f of fant) if (!f.morto) { f.medo = true; if (!f.sai) f.d = { left: 'right', right: 'left', up: 'down', down: 'up' }[f.d]; } }
            if (comidas === 50 || comidas === 100) fruta = 560;
            if (!restam) { limpou = 100; gb.som('nivel'); }
        }
        if (fruta && Math.hypot(eu.x - 9 * C, eu.y - 11 * C) < 6) { const n = Math.min(5, fase) * 100; jogo.pontos += n; textos.push({ x: 9 * C, y: 11 * C, n, t: 50 }); fruta = 0; gb.som('item'); }
    }

    jogo.aperta = b => { if (DIR[b]) eu.quer = b; };
    jogo.labirinto = () => ({ fase, vidas, restam, past, eu, fant, medo });
    jogo.gesto = (t, d) => { if (t === 'desliza') eu.quer = d; };

    jogo.passo = () => {
        textos = textos.filter(t => --t.t);
        if (limpou) { if (!--limpou) { fase++; gb.anuncia(`Fase ${fase}.`); enche(); } return; }
        if (morrendo) { if (!--morrendo) { if (!vidas) jogo.fim = { nota: `FASE ${fase}` }; else poe(); } return; }
        if (espera) { espera--; return; }
        if (para) { para--; return; }
        relogio++;
        if (fruta) fruta--;
        if (medo && !--medo) for (const f of fant) f.medo = false;
        const veloz = 1 + Math.min(fase - 1, 8) * .035;
        // Dentro do corredor dá para voltar atrás na hora; curva só no centro da casa.
        const oposto = { left: 'right', right: 'left', up: 'down', down: 'up' };
        if (eu.quer === oposto[eu.d]) eu.d = eu.quer;
        eu.anda = anda(eu, M.eu * veloz, o => {
            const [x, y] = casa(o), livre = d => !muro(x + DIR[d][0], y + DIR[d][1]);
            if (livre(o.quer)) o.d = o.quer;
            return livre(o.d);
        });
        if (eu.anda) eu.a++;
        come();
        for (const f of fant) {
            if (f.sai) {
                f.sai--;
                f.y = 9 * C + Math.sin(f.sai / 6) * 1.5;
                if (!f.sai) { f.x = 9 * C; f.y = 7 * C; f.d = gb.sorte() < .5 ? 'left' : 'right'; }
                continue;
            }
            const tunel = Math.round(f.y / C) === 9 && (f.x < 3 * C || f.x > 15 * C);
            anda(f, f.morto ? 2 : M.v * veloz * (f.medo || tunel ? .6 : 1), pensa);
            if (f.morto || Math.hypot(f.x - eu.x, f.y - eu.y) > 6) continue;
            if (f.medo) {
                f.morto = true;
                const n = 200 << serie++;
                jogo.pontos += n;
                textos.push({ x: f.x, y: f.y, n, t: 40 });
                para = 22;
                gb.som('devora');
                gb.vibra(20);
                // Alinha à casa: a velocidade muda e o centro não pode ser pulado.
                [f.x, f.y] = casa(f).map(n => n * C);
            } else { vidas--; morrendo = 90; gb.som('perde'); gb.vibra([40, 40, 80]); return; }
        }
    };

    function fundo(v, pisca) {
        for (let y = 0; y < LINHAS; y++) for (let x = 0; x < COLS; x++) {
            const c = MAPA[y][x], px = X0 + x * C, py = Y0 + y * C;
            if (c === '-') v.rect(px, py + 3, C, 2, 1);
            if (c !== '#') continue;
            const cheio = (a, b) => { const q = MAPA[y + b]?.[x + a]; return q === undefined || q === '#'; };
            v.rect(px, py, C, C, pisca ? 0 : 2);
            if (!cheio(0, -1)) v.rect(px, py, C, 1, 3);
            if (!cheio(0, 1)) v.rect(px, py + C - 1, C, 1, 3);
            if (!cheio(-1, 0)) v.rect(px, py, 1, C, 3);
            if (!cheio(1, 0)) v.rect(px + C - 1, py, 1, C, 3);
            // Quinas arredondadas.
            for (const [a, b, i, j] of [[-1, -1, 0, 0], [1, -1, 7, 0], [-1, 1, 0, 7], [1, 1, 7, 7]]) {
                if (!cheio(a, 0) && !cheio(0, b)) v.ponto(px + i, py + j, 0);
                else if (cheio(a, 0) && cheio(0, b) && !cheio(a, b)) v.ponto(px + i, py + j, 3);
            }
        }
    }

    jogo.desenha = v => {
        v.limpa(0);
        fundo(v, limpou && limpou & 8);
        for (let y = 0; y < LINHAS; y++) for (let x = 0; x < COLS; x++) {
            const p = past[y][x];
            if (p === 1) v.rect(X0 + x * C + 3, Y0 + y * C + 3, 2, 2, 3);
            else if (p === 2 && (relogio & 16 || espera)) v.disco(X0 + x * C + 3, Y0 + y * C + 3, 3, 3);
        }
        if (fruta) v.figura(FRUTA, X0 + 9 * C, Y0 + 11 * C);
        v.corte(X0, 0, COLS * C, 144);
        if (!morrendo && !limpou) for (const f of fant) {
            const x = X0 + f.x - 1, y = Y0 + f.y - 1;
            if (f.morto) v.figura(OLHOS, x, y);
            else if (f.medo) v.figura(ASSUST, x, y, { cor: medo < 120 && medo & 8 ? 2 : -1 });
            else {
                v.figura(FANT[relogio >> 3 & 1], x, y);
                // Só há 4 tons: a testa diz quem é quem.
                if (f.i === 1) v.trama(x + 2, y + 6, 6, 3, 1, 3); else if (f.i === 2) v.rect(x + 2, y + 6, 6, 2, 1); else if (f.i === 3) { v.rect(x + 2, y + 1, 1, 8, 1); v.rect(x + 7, y + 1, 1, 8, 1); }
            }
        }
        if (!textos.length || !para) {
            const x = X0 + eu.x + 3, y = Y0 + eu.y + 3;
            const boca = morrendo ? 4 + (90 - morrendo) / 5 : [0, 2, 4, 2][eu.a >> 2 & 3], [dx, dy] = morrendo ? [0, -1] : DIR[eu.d];
            for (let j = -4; j <= 5; j++) for (let i = -4; i <= 5; i++) {
                const a = i - .5, b = j - .5;
                if (a * a + b * b > 22) continue;
                const f = a * dx + b * dy, l = Math.abs(a * dy + b * dx);
                if (morrendo ? Math.atan2(l, f) < (90 - morrendo) / 85 * 3.14 : f > -1 && l < (f + 1) * boca / 4) continue;
                v.ponto(x + i, y + j, 3);
            }
            if (!morrendo) { const [px, py] = dx ? [0, -2] : [-2, 0]; v.rect(x + px - (dx ? dx : 0), y + py - (dy ? dy : 0), 1, 1, 0); }
        }
        v.inteiro();
        for (const t of textos) v.texto(t.n, Math.max(0, Math.min(128, X0 + t.x - 10)), Y0 + t.y);
        v.rect(0, 0, 160, 7, 3);
        v.texto(zeros(jogo.pontos, 5), 2, 0, 0);
        v.centro(`F${fase}`, 0, 1, 84);
        for (let i = 0; i < Math.min(vidas - 1, 5); i++) { v.disco(154 - i * 8, 3, 2, 0); v.rect(155 - i * 8, 3, 2, 1, 3); }
        if (espera) { v.rect(48, Y0 + 11 * C - 2, 64, 11, 0); v.centro(espera > 50 ? 'PRONTO?' : 'VAI!', Y0 + 11 * C, 3, 80); }
    };
    enche();
    return jogo;
}

export default {
    id: 'comecome', titulo: 'COME-COME', nome: 'Come-Come', recorde: 'game-boy:comecome',
    texto: 'Limpe o labirinto e fuja dos fantasmas. Com a pastilha grande, a caça vira.',
    comandos: [['Direcional', 'andar'], ['Start', 'pausa']],
    gestos: 'desliza',
    modos: [{ id: 'easy', nome: 'FÁCIL', texto: 'Três fantasmas mais lentos' }, { id: 'normal', nome: 'NORMAL', texto: 'Quatro fantasmas' }],
    capa(v, t) {
        v.letreiro('COME-COME', 16, 3, 1);
        v.rect(0, 46, 160, 3, 3); v.rect(0, 90, 160, 3, 3); v.trama(0, 49, 160, 4, 1, 2); v.trama(0, 86, 160, 4, 1, 2);
        const x = t * .8 % 260 - 40;
        for (let i = 0; i < 12; i++) if (i * 14 + 4 > x + 6) v.rect(i * 14 + 4, 68, 3, 3, 3);
        const b = [1, 4, 7, 4][t >> 3 & 3];
        for (let j = -10; j <= 10; j++) for (let i = -10; i <= 10; i++) if (i * i + j * j < 108 && !(i > -2 && Math.abs(j) < (i + 2) * b / 9)) v.ponto(x + i, 69 + j, 3);
        v.rect(x - 1, 62, 2, 2, 0);
        for (let i = 0; i < 3; i++) v.escala(FANT[t >> 3 & 1], x - 44 - i * 24, 59, 20, 20);
    },
    cria
};
