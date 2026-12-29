// TETRIS (Tetris Guideline com a cara do aparelho)
// · Tabuleiro de 10 × 22, com 2 linhas ocultas em cima, onde as peças nascem. Descem 1 linha ao nascer.
// · Sorteio em saco de 7: cada sequência traz as 7 formas uma vez. Fila de 3 próximas.
// · Rotação SRS com a tabela oficial de deslocamentos (wall kicks): vale o primeiro livre.
// · Guarda: troca a peça da vez pela guardada, uma vez por peça.
// · Gravidade no nível n: t(n) = (0,8 − (n − 1) · 0,007)^(n − 1) s. No Fácil, t(1 + (n − 1) · 0,5) · 1,25.
//   O nível sobe a cada 10 linhas. Queda suave = gravidade × SDF (0 = instantânea). Queda rápida trava na hora.
// · Trava: 0,5 s no chão (0,7 s no Fácil). Mover ou girar reinicia a espera, no máximo 15 vezes por peça.
// · DAS/ARR: ao segurar o lado, a peça anda 1 casa, espera DAS ms e repete a cada ARR ms (0 = até a parede).
// · Pontos (× nível): simples 100, dupla 300, tripla 500, Tetris 800; T-spin 400/800/1200/1600; mini 100/200/400;
//   dois difíceis seguidos × 1,5; combo + 50 × combo; tudo limpo + 800/1200/1800/2000; queda suave 1 e rápida 2 por linha.
// · T-spin (3 cantos): a última ação foi girar o T e 3 das 4 diagonais do centro estão ocupadas. É cheio se os 2
//   cantos da frente estão ocupados ou se o giro usou o último deslocamento; senão é mini.
// · Fim: a peça nasce sobre blocos ou trava inteira acima da área visível.
import { guarda, le, PASSO } from '../sistema.js?v=1';

const COLS = 10, OCULTAS = 2, LINHAS = 22, FILA = 3, T = 7, X0 = 5, Y0 = 2;
const TIPOS = 'IJLOSTZ';
const ID = { I: 1, L: 2, J: 3, O: 4, Z: 5, S: 6, T: 7 };
const SHAPES = {
    I: [[0, 0, 0, 0], [1, 1, 1, 1], [0, 0, 0, 0], [0, 0, 0, 0]],
    J: [[1, 0, 0], [1, 1, 1], [0, 0, 0]],
    L: [[0, 0, 1], [1, 1, 1], [0, 0, 0]],
    O: [[1, 1], [1, 1]],
    S: [[0, 1, 1], [1, 1, 0], [0, 0, 0]],
    T: [[0, 1, 0], [1, 1, 1], [0, 0, 0]],
    Z: [[1, 1, 0], [0, 1, 1], [0, 0, 0]],
};

// As 4 rotações de cada peça como listas de casas. Horário: novo[y][x] = velho[n − 1 − x][y].
const GIROS = {};
for (const tipo of TIPOS) {
    let m = SHAPES[tipo];
    GIROS[tipo] = Array.from({ length: 4 }, () => {
        const casas = [];
        m.forEach((l, y) => l.forEach((c, x) => { if (c) casas.push([x, y]); }));
        const n = m.length, velho = m;
        m = velho.map((l, y) => l.map((_, x) => velho[n - 1 - x][y]));
        return casas;
    });
}

// Deslocamentos do SRS em (x, y) com y para cima, como na especificação; ao aplicar, o y inverte. 0 = nascimento, 1 = R, 2 = 180°, 3 = L.
const KICKS_JLSTZ = {
    '0>1': [[0, 0], [-1, 0], [-1, 1], [0, -2], [-1, -2]],
    '1>0': [[0, 0], [1, 0], [1, -1], [0, 2], [1, 2]],
    '1>2': [[0, 0], [1, 0], [1, -1], [0, 2], [1, 2]],
    '2>1': [[0, 0], [-1, 0], [-1, 1], [0, -2], [-1, -2]],
    '2>3': [[0, 0], [1, 0], [1, 1], [0, -2], [1, -2]],
    '3>2': [[0, 0], [-1, 0], [-1, -1], [0, 2], [-1, 2]],
    '3>0': [[0, 0], [-1, 0], [-1, -1], [0, 2], [-1, 2]],
    '0>3': [[0, 0], [1, 0], [1, 1], [0, -2], [1, -2]],
};
const KICKS_I = {
    '0>1': [[0, 0], [-2, 0], [1, 0], [-2, -1], [1, 2]],
    '1>0': [[0, 0], [2, 0], [-1, 0], [2, 1], [-1, -2]],
    '1>2': [[0, 0], [-1, 0], [2, 0], [-1, 2], [2, -1]],
    '2>1': [[0, 0], [1, 0], [-2, 0], [1, -2], [-2, 1]],
    '2>3': [[0, 0], [2, 0], [-1, 0], [2, 1], [-1, -2]],
    '3>2': [[0, 0], [-2, 0], [1, 0], [-2, -1], [1, 2]],
    '3>0': [[0, 0], [1, 0], [-2, 0], [1, -2], [-2, 1]],
    '0>3': [[0, 0], [-1, 0], [2, 0], [-1, 2], [2, -1]],
};

const LINHA = [0, 100, 300, 500, 800];
const TSPIN = [400, 800, 1200, 1600];
const MINI = [100, 200, 400, 400];
const LIMPO = [0, 800, 1200, 1800, 2000];
const TRAVA = { easy: 700, normal: 500 };
const REINICIOS = 15;
const SOME = 220; // ms de animação da linha

const CHAVE_AJUSTES = 'tetris90s:settings';
export const PADRAO = { das: 167, arr: 33, sdf: 20, ghost: true, haptics: true };
const entre = (v, a, b, padrao) => Number.isFinite(+v) ? Math.min(b, Math.max(a, Math.round(+v))) : padrao;
export function limpaAjustes(salvo) {
    const j = { ...PADRAO, ...salvo };
    return {
        das: entre(j.das, 50, 300, PADRAO.das), arr: entre(j.arr, 0, 100, PADRAO.arr),
        sdf: [0, 5, 10, 20, 40].includes(+j.sdf) ? +j.sdf : PADRAO.sdf, ghost: j.ghost !== false, haptics: j.haptics !== false
    };
}
function lidos() { try { return JSON.parse(le(CHAVE_AJUSTES, '{}')); } catch { return {}; } }
export const ajustes = limpaAjustes(lidos());
export function ajusta(novo) { Object.assign(ajustes, limpaAjustes({ ...ajustes, ...novo })); guarda(CHAVE_AJUSTES, JSON.stringify(ajustes)); }

export function gravidade(nivel, modo) {
    if (modo === 'easy') {
        const n = 1 + (nivel - 1) * .5;
        return Math.max(.007, .8 - (n - 1) * .007) ** (n - 1) * 1250;
    }
    const n = Math.min(nivel, 15);
    return (.8 - (n - 1) * .007) ** (n - 1) * 1000;
}

/** Cada peça tem a própria textura, já que só há 4 tons. */
function bloco(v, x, y, id, t = T) {
    v.rect(x, y, t, t, 3);
    if (t < 5) { v.rect(x, y, t - 1, t - 1, id % 3 === 0 ? 2 : 3); if (id % 3 === 1) v.rect(x + 1, y + 1, t - 3, t - 3, 0); v.rect(x + t - 1, y, 1, t, 0); v.rect(x, y + t - 1, t, 1, 0); return; }
    switch (id) {
        case 1: v.rect(x + 1, y + 1, 5, 5, 2); v.rect(x + 2, y + 2, 2, 2, 0); break;
        case 2: v.rect(x + 1, y + 1, 5, 5, 0); v.rect(x + 2, y + 2, 3, 3, 1); break;
        case 3: v.rect(x + 1, y + 1, 5, 5, 1); v.rect(x + 1, y + 1, 4, 1, 0); v.rect(x + 1, y + 1, 1, 4, 0); break;
        case 4: v.rect(x + 1, y + 1, 5, 5, 0); v.rect(x + 2, y + 2, 3, 3, 3); break;
        case 5: v.rect(x + 1, y + 1, 5, 5, 2); v.ponto(x + 3, y + 3, 0); break;
        case 6: v.rect(x + 1, y + 1, 5, 5, 1); v.rect(x + 3, y + 3, 1, 1, 3); break;
        default: v.rect(x + 1, y + 1, 5, 5, 2); v.rect(x + 1, y + 1, 5, 1, 1); v.rect(x + 1, y + 1, 1, 5, 1); v.rect(x + 3, y + 3, 2, 2, 3);
    }
}

function miudo(v, tipo, cx, cy) {
    const casas = GIROS[tipo][0], xs = casas.map(c => c[0]), ys = casas.map(c => c[1]);
    const w = Math.max(...xs) - Math.min(...xs) + 1, h = Math.max(...ys) - Math.min(...ys) + 1;
    for (const [x, y] of casas) bloco(v, Math.round(cx - w * 2.5) + (x - Math.min(...xs)) * 5, Math.round(cy - h * 2.5) + (y - Math.min(...ys)) * 5, ID[tipo], 5);
}

function cria(gb, modo) {
    const arena = Array.from({ length: LINHAS }, () => new Array(COLS).fill(0));
    const p = { tipo: null, giro: 0, x: 0, y: 0 };
    const jogo = { pontos: 0, fim: null, arena, peca: p, linhas: 0, nivel: 1 };
    let fila = [], saco = [], reserva = null, usou = false, combo = -1, seguidos = false;
    let ultima = '', chute = 0, trava = 0, reinicios = 0, fundo = 0, queda = 0, some = null;
    let dir = 0, das = 0, arr = 0, carregou = false, suave = false;
    let brilho = 0, travadas = [], rastro = null, treme = 0, frase = [], fraseT = 0;
    const vibra = m => { if (ajustes.haptics) gb.vibra(m); };
    const pode = () => !jogo.fim && !some && p.tipo;

    function tira() {
        if (!saco.length) {
            saco = [...TIPOS];
            for (let i = 6; i > 0; i--) { const j = gb.dado(i + 1); [saco[i], saco[j]] = [saco[j], saco[i]]; }
        }
        return saco.shift();
    }
    const enche = () => { while (fila.length < FILA) fila.push(tira()); };

    function bate(tipo, giro, x, y) {
        for (const [cx, cy] of GIROS[tipo][giro]) {
            const ax = x + cx, ay = y + cy;
            if (ax < 0 || ax >= COLS || ay >= LINHAS || (ay >= 0 && arena[ay][ax])) return true;
        }
        return false;
    }
    const noChao = () => bate(p.tipo, p.giro, p.x, p.y + 1);

    function nasce(tipo) {
        Object.assign(p, { tipo, giro: 0, x: tipo === 'O' ? 4 : 3, y: 0 });
        trava = reinicios = queda = chute = 0;
        ultima = '';
        if (bate(tipo, 0, p.x, 0)) { p.tipo = null; return acaba(); }
        if (!bate(tipo, 0, p.x, 1)) p.y++;
        fundo = p.y;
        return true;
    }
    function proxima() { enche(); const t = fila.shift(); enche(); usou = false; return nasce(t); }
    function acaba() { jogo.fim = { nota: `${jogo.linhas} LINHAS` }; return false; }

    function mexeu() {
        if (p.y > fundo) { fundo = p.y; reinicios = 0; }
        if (noChao() && reinicios < REINICIOS) { reinicios++; trava = 0; }
    }
    function move(d) {
        if (!pode() || bate(p.tipo, p.giro, p.x + d, p.y)) return false;
        p.x += d;
        ultima = 'move';
        mexeu();
        return true;
    }
    function gira(d) {
        if (!pode()) return false;
        if (p.tipo === 'O') { gb.som('gira1'); return false; }
        const para = (p.giro + d + 4) % 4;
        const testes = (p.tipo === 'I' ? KICKS_I : KICKS_JLSTZ)[`${p.giro}>${para}`];
        for (let i = 0; i < testes.length; i++) {
            const x = p.x + testes[i][0], y = p.y - testes[i][1];
            if (bate(p.tipo, para, x, y)) continue;
            Object.assign(p, { x, y, giro: para });
            ultima = 'gira';
            chute = i;
            mexeu();
            gb.som(i ? 'chute' : 'gira1');
            return true;
        }
        return false;
    }
    function desce() {
        if (noChao()) return false;
        p.y++;
        ultima = 'desce';
        if (p.y > fundo) { fundo = p.y; reinicios = trava = 0; }
        return true;
    }
    function derruba() {
        if (!pode()) return;
        const de = p.y;
        while (desce()) { /* até encostar */ }
        jogo.pontos += (p.y - de) * 2;
        const xs = GIROS[p.tipo][p.giro].map(c => p.x + c[0]);
        rastro = { x: Math.min(...xs), w: Math.max(...xs) - Math.min(...xs) + 1, y0: de, y1: p.y, t: 9 };
        treme = 5;
        gb.som('derruba');
        vibra(12);
        assenta();
    }
    function troca() {
        if (!pode() || usou) return;
        const atual = p.tipo, volta = reserva;
        usou = true;
        reserva = atual;
        gb.som('guarda');
        if (volta) nasce(volta);
        else { enche(); const t = fila.shift(); enche(); nasce(t); }
    }

    function tspin() {
        if (p.tipo !== 'T' || ultima !== 'gira') return '';
        const cheio = (x, y) => x < 0 || x >= COLS || y >= LINHAS || (y >= 0 && arena[y][x] !== 0);
        const cx = p.x + 1, cy = p.y + 1;
        const a = cheio(cx - 1, cy - 1), b = cheio(cx + 1, cy - 1), c = cheio(cx - 1, cy + 1), d = cheio(cx + 1, cy + 1);
        if (a + b + c + d < 3) return '';
        const frente = [[a, b], [b, d], [c, d], [a, c]][p.giro];
        return (frente[0] && frente[1]) || chute === 4 ? 'cheio' : 'mini';
    }

    function assenta() {
        const giro = tspin();
        let oculta = true;
        travadas = [];
        for (const [cx, cy] of GIROS[p.tipo][p.giro]) {
            const x = p.x + cx, y = p.y + cy;
            if (y >= 0) arena[y][x] = ID[p.tipo];
            if (y >= OCULTAS) oculta = false;
            travadas.push([x, y]);
        }
        brilho = 8;
        p.tipo = null;
        if (oculta) return acaba();
        const cheias = [];
        arena.forEach((l, y) => { if (l.every(Boolean)) cheias.push(y); });
        pontua(cheias.length, giro);
        if (cheias.length) {
            some = { linhas: cheias, t: SOME, troca: false, gira: 0 };
            vibra(cheias.length === 4 ? [20, 30, 40] : 22);
        } else { gb.som('trava'); proxima(); }
    }

    function recolhe() {
        const { linhas, troca: t, gira: g } = some;
        some = null;
        for (let i = linhas.length - 1; i >= 0; i--) arena.splice(linhas[i], 1);
        for (let i = 0; i < linhas.length; i++) arena.unshift(new Array(COLS).fill(0));
        if (!proxima()) return;
        // A troca vem antes do giro, para orientar a peça que de fato entrou.
        if (t) troca();
        if (g) gira(g);
    }

    function pontua(n, giro) {
        const nivel = jogo.nivel;
        let pts = giro === 'cheio' ? TSPIN[n] : giro === 'mini' ? MINI[n] : LINHA[n];
        const rotulo = giro === 'cheio' ? ['T-SPIN', 'T-SPIN 1', 'T-SPIN 2', 'T-SPIN 3'][n] : giro === 'mini' && n ? 'T-MINI' : n === 4 ? 'TETRIS!' : '';
        const dificil = n === 4 || (giro && n > 0);
        const partes = [];
        if (rotulo) partes.push(rotulo);
        if (dificil) { if (seguidos) { pts = Math.floor(pts * 1.5); partes.push('B2B'); } seguidos = true; } else if (n) seguidos = false;
        pts *= nivel;
        if (n) { combo++; if (combo) { pts += 50 * combo * nivel; partes.push(`COMBO ${combo}`); } } else combo = -1;
        if (n && arena.reduce((s, l) => s + l.filter(Boolean).length, 0) === n * COLS) { pts += LIMPO[n] * nivel; partes.unshift('LIMPO!'); }
        jogo.pontos += pts;
        if (n) {
            jogo.linhas += n;
            jogo.nivel = Math.floor(jogo.linhas / 10) + 1;
            gb.som(giro === 'cheio' ? 'tspin' : n === 4 ? 'quatro' : 'linha');
            if (combo > 0) gb.som('combo', combo);
            if (jogo.nivel > nivel) { gb.som('nivel'); partes.push(`NÍVEL ${jogo.nivel}`); gb.anuncia(`Nível ${jogo.nivel}.`); }
            if (!partes.length) partes.push(`+${pts}`);
        } else if (giro === 'cheio') gb.som('tspin');
        if (partes.length) { frase = partes; fraseT = 78; }
    }

    jogo.acao = a => {
        if (some) {
            // Durante a animação guarda o último giro e uma troca. A queda rápida nunca atravessa para a peça seguinte.
            if (a === 'a') some.gira = 1; else if (a === 'b') some.gira = -1; else if (a === 'select') some.troca = true;
            return;
        }
        if (a === 'a') gira(1); else if (a === 'b') gira(-1); else if (a === 'up') derruba(); else if (a === 'select') troca();
    };
    jogo.aperta = b => {
        if (b === 'left' || b === 'right') {
            dir = b === 'left' ? -1 : 1;
            das = arr = 0;
            carregou = false;
            if (move(dir)) gb.som('move');
        } else if (b === 'down') {
            suave = true;
            queda = 0;
            if (pode() && ajustes.sdf && desce()) jogo.pontos++;
        } else jogo.acao(b);
    };
    jogo.solta = b => {
        if (b === 'down') { suave = false; queda = 0; }
        if (b !== 'left' && b !== 'right') return;
        if (dir !== (b === 'left' ? -1 : 1)) return;
        dir = gb.tem(b === 'left' ? 'right' : 'left') ? -dir : 0;
        das = arr = 0;
        carregou = false;
    };

    // Gestos no visor: tocar gira, arrastar move casa a casa, deslizar rápido para baixo derruba e para cima guarda.
    jogo.gesto = (tipo, n) => {
        if (tipo === 'toque') jogo.acao('a');
        else if (tipo === 'lado') { for (let i = 0; i < Math.abs(n); i++) if (move(Math.sign(n)) && !i) gb.som('move'); }
        else if (tipo === 'desce') { for (let i = 0; i < n; i++) if (pode() && desce()) jogo.pontos++; }
        else if (tipo === 'baixo') jogo.acao('up');
        else if (tipo === 'cima') jogo.acao('select');
    };

    function repete() {
        if (!dir) return;
        das += PASSO;
        if (!carregou) { if (das < ajustes.das) return; carregou = true; arr = ajustes.arr; }
        if (!pode()) return;
        if (!ajustes.arr) { while (move(dir)) { /* até a parede */ } return; }
        arr += PASSO;
        while (arr >= ajustes.arr) { arr -= ajustes.arr; if (!move(dir)) { arr = 0; break; } }
    }

    jogo.passo = () => {
        if (brilho) brilho--;
        if (treme) treme--;
        if (fraseT) fraseT--;
        if (rastro && !--rastro.t) rastro = null;
        if (some) {
            some.t -= PASSO;
            if (dir) { das += PASSO; if (das >= ajustes.das) carregou = true; }
            if (some.t <= 0) recolhe();
            return;
        }
        if (!p.tipo) return;
        repete();
        if (!pode()) return;
        const g = gravidade(jogo.nivel, modo);
        if (suave && !ajustes.sdf) { while (desce()) jogo.pontos++; }
        else {
            const cada = suave ? Math.max(1000 / 120, g / ajustes.sdf) : g;
            queda += PASSO;
            for (let i = 0; queda >= cada && i < 25; i++) {
                queda -= cada;
                if (!desce()) { queda = 0; break; }
                if (suave) jogo.pontos++;
            }
        }
        if (noChao()) { trava += PASSO; if (trava >= TRAVA[modo]) assenta(); } else trava = 0;
    };

    jogo.desenha = v => {
        v.limpa(1);
        // Paredes de tijolo dos dois lados do poço.
        for (const x of [0, 75]) { v.rect(x, 0, 5, 144, 2); for (let y = 0; y < 144; y += 6) { v.rect(x, y, 5, 1, 3); v.rect(x + (y / 6 & 1 ? 1 : 3), y, 1, 6, 3); } }
        v.rect(X0, 0, 70, 144, 0);
        const oy = Y0 + (treme > 2 ? 1 : 0), py = y => oy + (y - OCULTAS) * T;
        v.corte(X0, 0, 70, 144);
        for (let y = 0; y < 20; y++) for (let x = 0; x < COLS; x++) v.ponto(X0 + x * T + 3, Y0 + y * T + 3, 1);
        if (rastro) for (let i = 0; i < rastro.w; i++) for (let y = py(rastro.y0); y < py(rastro.y1); y += 2 + (9 - rastro.t >> 1)) v.rect(X0 + (rastro.x + i) * T + 1, y, 5, 1, 1);
        for (let y = OCULTAS; y < LINHAS; y++) for (let x = 0; x < COLS; x++) if (arena[y][x]) bloco(v, X0 + x * T, py(y), arena[y][x]);
        if (brilho > 3) for (const [x, y] of travadas) v.rect(X0 + x * T + 1, py(y) + 1, 5, 5, 0);
        if (some) {
            const k = 1 - some.t / SOME, meio = Math.min(5, Math.ceil(k * 6));
            for (const y of some.linhas) { v.rect(X0 + (5 - meio) * T, py(y), meio * 2 * T, T, k < .5 ? 3 : 0); }
        }
        if (p.tipo) {
            if (ajustes.ghost) {
                let y = p.y;
                while (!bate(p.tipo, p.giro, p.x, y + 1)) y++;
                if (y > p.y) for (const [cx, cy] of GIROS[p.tipo][p.giro]) v.moldura(X0 + (p.x + cx) * T, py(y + cy), T, T, 2);
            }
            for (const [cx, cy] of GIROS[p.tipo][p.giro]) bloco(v, X0 + (p.x + cx) * T, py(p.y + cy), ID[p.tipo]);
            if (trava) v.rect(X0, 142, Math.round(70 * (1 - trava / TRAVA[modo])), 2, 3);
        }
        if (fraseT) {
            const h = frase.length * 11 + 5, y = 44 - Math.max(0, 12 - fraseT);
            v.rect(X0, y, 70, h, 3); v.rect(X0, y + 1, 70, h - 2, 0);
            frase.forEach((f, i) => v.centro(f, y + 5 + i * 11, 3, X0 + 35));
        }
        v.inteiro();
        const caixa = (y, h) => { v.rect(82, y, 77, h, 3); v.rect(83, y + 1, 75, h - 2, 0); };
        caixa(1, 31);
        v.texto('PRÓXIMAS', 88, 6);
        fila.slice(0, FILA).forEach((t, i) => miudo(v, t, 96 + i * 25, 22));
        caixa(34, 19);
        v.texto('GUARDA', 86, 40, usou ? 2 : 3);
        if (reserva) miudo(v, reserva, 147, 43); else v.moldura(137, 39, 18, 9, 1);
        caixa(55, 25);
        v.texto('PONTOS', 86, 59, 2); v.direita(jogo.pontos, 155, 69);
        caixa(82, 33);
        v.texto('NÍVEL', 86, 88, 2); v.direita(jogo.nivel, 155, 88);
        v.texto('LINHAS', 86, 99, 2); v.direita(jogo.linhas, 155, 99);
        v.rect(86, 109, 69, 3, 1); v.rect(86, 109, Math.round(jogo.linhas % 10 * 6.9), 3, 3);
        caixa(117, 25);
        v.texto('RECORDE', 86, 121, 2); v.direita(Math.max(jogo.pontos, +le('tetris90s:highscore', 0) || 0), 155, 131);
    };

    enche();
    proxima();
    return jogo;
}

export default {
    id: 'tetris', titulo: 'TETRIS', nome: 'Tetris', recorde: 'tetris90s:highscore', chaveModo: 'tetris90s:mode',
    texto: 'Encaixe as peças e complete linhas. Quatro de uma vez valem mais.',
    comandos: [['◀ ▶', 'mover'], ['▼', 'descer'], ['▲', 'derrubar'], ['A e B', 'girar'], ['Select', 'guardar peça']],
    teclas: { ArrowUp: 'a', KeyW: 'a', Space: 'up', KeyQ: 'b', ControlLeft: 'b', ControlRight: 'b' },
    textoTeclas: 'Espaço derruba · ↑ ou X gira · Z gira ao contrário · C guarda',
    ajustes: true, gestos: 'peca',
    modos: [{ id: 'easy', nome: 'FÁCIL', texto: 'Peças caem devagar' }, { id: 'normal', nome: 'NORMAL', texto: 'Velocidade oficial' }],
    // Korobeiniki, canção popular russa do século XIX em domínio público.
    musica: {
        bpm: 144, vozes: [
            { ganho: .032, corta: .82, notas: 'E5:4 B4:2 C5:2 D5:4 C5:2 B4:2 A4:4 A4:2 C5:2 E5:4 D5:2 C5:2 B4:6 C5:2 D5:4 E5:4 C5:4 A4:4 A4:8 R:2 D5:4 F5:2 A5:4 G5:2 F5:2 E5:6 C5:2 E5:4 D5:2 C5:2 B4:4 B4:2 C5:2 D5:4 E5:4 C5:4 A4:4 A4:4 R:4' },
            { tipo: 'triangle', ganho: .085, corta: .7, notas: 'E2:2 E3:2 E2:2 E3:2 E2:2 E3:2 E2:2 E3:2 A2:2 A3:2 A2:2 A3:2 A2:2 A3:2 A2:2 A3:2 G#2:2 G#3:2 G#2:2 G#3:2 E2:2 E3:2 E2:2 E3:2 A2:2 A3:2 A2:2 A3:2 A2:2 A3:2 B2:2 C3:2 D3:2 D2:2 D3:2 D2:2 D3:2 D2:2 D3:2 D2:2 C2:2 C3:2 C2:2 C3:2 C2:2 C3:2 C2:2 C3:2 B2:2 B3:2 B2:2 B3:2 E2:2 E3:2 E2:2 G#2:2 A2:2 E3:2 A2:2 E3:2 A2:4 R:4' }
        ]
    },
    capa(v, t) {
        v.limpa(3);
        for (let i = 0; i < 40; i++) v.ponto(i * 67 % 160, i * 41 % 66, i % 3 ? 2 : 1);
        // Cúpulas ao fundo, na linha do horizonte.
        for (const [x, h, w] of [[8, 26, 14], [30, 34, 18], [58, 44, 22], [92, 36, 18], [118, 28, 14], [138, 22, 12]]) {
            v.rect(x, 104 - h, w, h, 2);
            v.disco(x + w / 2, 104 - h, w / 2, 2);
            v.rect(x + w / 2 - 1, 104 - h - w / 2 - 6, 2, 7, 2);
            v.rect(x + w / 2 - 3, 104 - h + 8, 5, 7, (t >> 5) + x & 4 ? 0 : 1);
        }
        const casas = [['T', 12, 1], ['I', 76, 0], ['S', 122, 2]];
        casas.forEach(([tipo, x, i]) => { const y = (t * (.3 + i * .08) + i * 46) % 124 - 20; for (const [cx, cy] of GIROS[tipo][i]) bloco(v, x + cx * T, y + cy * T, ID[tipo]); });
        v.rect(10, 14, 140, 28, 0); v.moldura(12, 16, 136, 24, 3);
        v.letreiro('TETRIS', 21, 3, 1);
    },
    cria
};
