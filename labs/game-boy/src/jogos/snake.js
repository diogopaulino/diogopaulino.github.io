// SNAKE
// · A cobra anda uma casa a cada `espera` ms. Cada maçã vale 10 pontos, faz a cobra crescer 1 casa e encurta o
//   passo: espera = max(mínimo, base − (pontos / 10) · degrau).
// · A lógica anda em casas inteiras; o desenho desliza a cabeça e a cauda pela fração do passo já percorrida.
// · Fila de até 3 curvas, uma por passo, cada uma validada contra a última da fila: dois toques rápidos fazem
//   uma volta em U sem a cobra se morder.
// · Fácil: atravessa as paredes e acelera devagar. Normal: a parede encerra a partida.
// · Encher o tabuleiro inteiro é vitória.
import { figura, zeros } from '../visor.js?v=1';
import { PASSO } from '../sistema.js?v=1';

const COLS = 20, LINHAS = 17, C = 8, TOPO = 8;
const MODOS = {
    easy: { base: 175, minimo: 100, degrau: 2, atravessa: true },
    normal: { base: 130, minimo: 65, degrau: 3, atravessa: false }
};
const MACA = figura(`
....3...
...3.33.
.333333.
31133333
31333333
33333323
.333323.
..3333..`);
const DIR = { left: [-1, 0], right: [1, 0], up: [0, -1], down: [0, 1] };

function cria(gb, modo) {
    const M = MODOS[modo];
    const meio = LINHAS >> 1;
    let cobra = [[6, meio], [5, meio], [4, meio]];
    let dir = [1, 0], curvas = [], espera = M.base, tempo = 0, parada = true, maca = null, brilho = 0, bolos = [];
    const jogo = { pontos: 0, fim: null };

    function poeMaca() {
        const cheias = new Set(cobra.map(([x, y]) => y * COLS + x));
        // Sorteia entre as casas livres, todas com a mesma chance.
        let n = gb.dado(COLS * LINHAS - cheias.size);
        for (let i = 0; i < COLS * LINHAS; i++) if (!cheias.has(i) && n-- === 0) return (maca = [i % COLS, Math.floor(i / COLS)]);
        maca = null;
    }
    poeMaca();

    jogo.mapa = () => ({ cobra, maca, dir, curvas });
    jogo.aperta = b => {
        const d = DIR[b];
        if (!d) return;
        const [ax, ay] = curvas.at(-1) || dir;
        const oposta = d[0] === -ax && d[1] === -ay;
        if (parada && oposta) { cobra.reverse(); dir = d; parada = false; tempo = 0; gb.som('vira'); return; }
        if (oposta || (!parada && d[0] === ax && d[1] === ay) || curvas.length >= 3) return;
        curvas.push(d);
        if (parada) { parada = false; tempo = 0; }
        gb.som('vira');
    };

    function anda() {
        if (curvas.length) dir = curvas.shift();
        const cabeca = [cobra[0][0] + dir[0], cobra[0][1] + dir[1]];
        if (M.atravessa) {
            cabeca[0] = (cabeca[0] + COLS) % COLS;
            cabeca[1] = (cabeca[1] + LINHAS) % LINHAS;
        } else if (cabeca[0] < 0 || cabeca[0] >= COLS || cabeca[1] < 0 || cabeca[1] >= LINHAS) {
            jogo.fim = { nota: `${cobra.length} ANÉIS` };
            return;
        }
        const come = maca && cabeca[0] === maca[0] && cabeca[1] === maca[1];
        // A casa da cauda fica livre quando a cobra não cresce: virar para ela não é mordida.
        const n = come ? cobra.length : cobra.length - 1;
        for (let i = 0; i < n; i++) if (cobra[i][0] === cabeca[0] && cobra[i][1] === cabeca[1]) return void (jogo.fim = { nota: `${cobra.length} ANÉIS` });
        cobra.unshift(cabeca);
        bolos = bolos.map(b => b + 1).filter(b => b < cobra.length - 1);
        if (!come) return void cobra.pop();
        jogo.pontos += 10;
        espera = Math.max(M.minimo, M.base - jogo.pontos / 10 * M.degrau);
        poeMaca();
        brilho = 12;
        bolos.push(0);
        gb.som('come');
        gb.vibra(12);
        if (!maca) jogo.fim = { vitoria: true, nota: 'TODAS AS CASAS!' };
    }

    jogo.passo = () => {
        if (brilho) brilho--;
        if (parada) return;
        tempo += PASSO;
        while (tempo >= espera && !jogo.fim) { tempo -= espera; anda(); }
    };

    const passoEntre = (a, b) => {
        let x = b[0] - a[0], y = b[1] - a[1];
        if (x > 1) x = -1; else if (x < -1) x = 1;
        if (y > 1) y = -1; else if (y < -1) y = 1;
        return [x, y];
    };

    jogo.desenha = v => {
        v.limpa(0);
        for (let y = 0; y < LINHAS; y++) for (let x = 0; x < COLS; x++) v.ponto(x * C + 3, TOPO + y * C + 4, 1);
        const f = parada || jogo.fim ? 0 : Math.min(1, tempo / espera);
        const prox = curvas[0] || dir;
        const cresce = maca && !parada && (cobra[0][0] + prox[0] + COLS) % COLS === maca[0] && (cobra[0][1] + prox[1] + LINHAS) % LINHAS === maca[1];
        if (maca) v.figura(MACA, maca[0] * C, TOPO + maca[1] * C);

        const n = cobra.length, trechos = [];
        cobra.forEach((p, i) => {
            const x = p[0] * C, y = TOPO + p[1] * C;
            if (i === 0) trechos.push([x, y, x + prox[0] * f * C, y + prox[1] * f * C, i]);
            else {
                const s = passoEntre(cobra[i - 1], p), k = i === n - 1 && !cresce ? f : 0;
                // Do anel até o vizinho da frente; ao atravessar a borda sai dos dois lados e o corte do visor resolve.
                trechos.push([x - s[0] * k * C, y - s[1] * k * C, x - s[0] * C, y - s[1] * C, i]);
                const q = cobra[i - 1];
                if (Math.abs(p[0] - q[0]) > 1 || Math.abs(p[1] - q[1]) > 1) trechos.push([q[0] * C + s[0] * C, TOPO + q[1] * C + s[1] * C, q[0] * C, TOPO + q[1] * C, i]);
            }
        });
        v.corte(0, TOPO, 160, 136);
        for (const [m, cor] of [[0, 3], [2, jogo.fim ? 0 : 1]]) for (const [x0, y0, x1, y1, i] of trechos) {
            const g = m === 0 && bolos.includes(i) ? 0 : 1;
            v.rect(Math.min(x0, x1) + g + m, Math.min(y0, y1) + g + m, Math.abs(x1 - x0) + C - 2 * (g + m), Math.abs(y1 - y0) + C - 2 * (g + m), cor);
        }
        cobra.forEach((p, i) => { if (i && i % 2) v.rect(p[0] * C + 3, TOPO + p[1] * C + 3, 2, 2, 3); });
        // Cabeça cheia, com os dois olhos virados para onde ela vai.
        const hx = Math.round(cobra[0][0] * C + prox[0] * f * C), hy = Math.round(TOPO + cobra[0][1] * C + prox[1] * f * C);
        for (const [ox, oy] of [[0, 0], [-COLS * C, 0], [COLS * C, 0], [0, -LINHAS * C], [0, LINHAS * C]]) {
            const x = hx + ox, y = hy + oy;
            v.rect(x, y, C, C, 3);
            for (const l of [-1, 1]) {
                const ex = x + 3 + (prox[0] ? prox[0] * 1 : l * 2), ey = y + 3 + (prox[1] ? prox[1] * 1 : l * 2);
                v.rect(ex, ey, 2, 2, 0);
            }
            if (brilho > 6) v.rect(x + 3 + prox[0] * 3, y + 3 + prox[1] * 3, 2, 2, 1);
        }
        v.inteiro();
        v.rect(0, 0, 160, TOPO, 3);
        v.texto(zeros(jogo.pontos, 4), 2, 1, 0);
        const nivel = 1 + Math.round((M.base - espera) / (M.base - M.minimo) * 9);
        v.centro(`NV ${nivel}`, 1, 1);
        v.direita(`${cobra.length}`, 157, 1, 0);
        if (parada) {
            v.janela(16, 92, 128, 30);
            v.centro('ESCOLHA PARA', 99);
            v.centro('ONDE IR', 109);
        }
    };
    return jogo;
}

export default {
    id: 'snake', titulo: 'SNAKE', nome: 'Snake', recorde: 'snakeHighScore', chaveModo: 'snakeMode',
    texto: 'Coma as maçãs, cresça e não morda a própria cauda.',
    comandos: [['Direcional', 'virar'], ['Start', 'pausa']],
    gestos: 'desliza',
    modos: [{ id: 'easy', nome: 'FÁCIL', texto: 'Atravessa as paredes' }, { id: 'normal', nome: 'NORMAL', texto: 'A parede encerra' }],
    musica: {
        bpm: 118, vozes: [
            { ganho: .028, corta: .5, notas: 'E4:2 G4:2 A4:2 R:2 A4:1 B4:1 A4:2 G4:2 R:2 E4:2 G4:2 A4:2 R:2 C5:2 B4:2 G4:2 R:2 E4:2 G4:2 A4:2 R:2 A4:1 B4:1 A4:2 G4:2 R:2 D4:2 E4:2 G4:2 E4:2 D4:2 C4:2 A3:2 R:2' },
            { tipo: 'triangle', ganho: .075, corta: .6, notas: 'A2:2 R:2 E3:2 R:2 A2:2 R:2 E3:2 R:2 A2:2 R:2 E3:2 R:2 F2:2 R:2 G2:2 R:2 A2:2 R:2 E3:2 R:2 A2:2 R:2 E3:2 R:2 D3:2 R:2 E3:2 R:2 A2:2 R:2 E3:2 R:2' }
        ]
    },
    capa(v, t) {
        for (let y = 0; y < 13; y++) for (let x = 0; x < 20; x++) v.ponto(x * 8 + 3, y * 8 + 4, 1);
        v.letreiro('SNAKE', 14, 3, 1, 3);
        const p = [];
        for (let x = 0; x < 17; x++) p.push([x * 8 - 8, 72 + Math.round(Math.sin((x * 8 + t) / 13) * 9)]);
        for (const [x, y] of p) v.rect(x + 1, y + 1, 9, 9, 3);
        for (const [x, y] of p) v.rect(x + 3, y + 3, 7, 5, 1);
        p.forEach(([x, y], i) => { if (i % 2) v.rect(x + 4, y + 4, 2, 3, 3); });
        const [x, y] = p.at(-1);
        v.rect(x + 4, y - 1, 13, 13, 3);
        v.rect(x + 11, y + 1, 3, 3, 0); v.rect(x + 11, y + 7, 3, 3, 0);
        if (t % 40 < 20) { v.rect(x + 17, y + 5, 4, 1, 3); v.ponto(x + 21, y + 4, 3); v.ponto(x + 21, y + 6, 3); }
        v.figura(MACA, 148, 74);
    },
    cria
};
