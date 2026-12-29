// TIJOLADA
// · Rebata a bola e quebre todos os tijolos. Comum vale 10, reforçado (2 pancadas) 30, metal não quebra.
// · O ângulo de saída depende de onde a bola toca a raquete: ângulo = (toque / meia largura) · 62° a partir da vertical.
// · A bola acelera 1,5% a cada rebatida na raquete, até o teto do modo. Limpar o muro abre o próximo.
// · Um em cada sete tijolos solta uma cápsula: L raquete larga, M três bolas, T tiro (botão A), D devagar, V vida.
import { figura, zeros } from '../visor.js?v=1';

const TOPO = 11, CW = 14, CH = 7, COLS = 11, X0 = 3, Y0 = TOPO + 9, RY = 134;
const MODOS = { easy: { v: 1.45, teto: 2.4, larga: 30 }, normal: { v: 1.8, teto: 3.1, larga: 24 } };
// Cada muro: 1 a 3 comum (três tons), 5 reforçado, 9 metal.
const MUROS = [
    ['11111111111', '22222222222', '33333333333', '11111111111'],
    ['1.2.3.3.2.1', '.1.2.3.2.1.', '1.2.3.3.2.1', '.1.2.3.2.1.', '55555555555'],
    ['.....3.....', '....333....', '...32223...', '..3211123..', '.321555123.', '32115551123'],
    ['9.1111111.9', '9.2222222.9', '9.3355533.9', '9.2222222.9', '9.1111111.9'],
    ['..3.....3..', '...3...3...', '..3333333..', '.33.333.33.', '33333333333', '3.3333333.3', '3.3.....3.3', '...33.33...'],
    ['11133333111', '15533333551', '99.33533.99', '15533333551', '11133333111', '22222222222'],
    ['3..3.3.3..3', '33333333333', '35553535553', '3...1.1...3', '31111111113', '9222.5.2229'],
    ['55555555555', '51111111115', '51333333315', '51399999315', '51333333315', '51111111115', '55555555555']
];
const LETRAS = 'LMTDV';

function cria(gb, modo) {
    const M = MODOS[modo];
    const jogo = { pontos: 0, fim: null };
    let muro = 0, vidas = 3, tijolos, restam, bolas, caps, tiros, raq, larga, tiroT, largaT, lentoT, pedacos = [], aviso = 90, seguidas = 0, recarga = 0;

    function monta() {
        tijolos = MUROS[muro % MUROS.length].map(l => [...l].map(c => c === '.' ? 0 : +c));
        restam = tijolos.flat().filter(c => c && c !== 9).length;
        aviso = 90;
        poe();
    }
    function poe() {
        raq = 80; larga = M.larga; tiroT = largaT = lentoT = 0;
        bolas = [{ presa: true, x: 80, y: RY - 3, dx: 0, dy: 0 }];
        caps = []; tiros = []; seguidas = 0;
    }
    const ritmo = () => M.v * (1 + Math.min(muro, 10) * .04);

    function lanca(b) {
        const a = (gb.sorte() < .5 ? -1 : 1) * (.25 + gb.sorte(.3)), v = ritmo();
        Object.assign(b, { presa: false, dx: Math.sin(a) * v, dy: -Math.cos(a) * v });
        gb.som('rebate');
    }

    function acerta(l, c) {
        const t = tijolos[l]?.[c];
        if (!t) return false;
        if (t === 9) { gb.som('metal'); return true; }
        if (t === 5) { tijolos[l][c] = 3; gb.som('metal'); jogo.pontos += 10; return true; }
        tijolos[l][c] = 0;
        restam--;
        jogo.pontos += 10 + Math.min(seguidas, 9) * 2;
        gb.som('tijolo', seguidas++);
        const x = X0 + c * CW, y = Y0 + l * CH;
        for (let i = 0; i < 4; i++) pedacos.push({ x: x + 2 + i * 3, y: y + 2, dx: (i - 1.5) * .4, dy: -gb.sorte(1), t: 18 });
        if (gb.dado(7) === 0 && caps.length < 2) caps.push({ x: x + 2, y, k: gb.dado(12) === 0 ? 4 : gb.dado(4) });
        return true;
    }
    const casa = (x, y) => [Math.floor((y - Y0) / CH), Math.floor((x - X0) / CW)];

    function rola(b) {
        const v = Math.hypot(b.dx, b.dy) * (lentoT ? .62 : 1), n = Math.ceil(v), k = (lentoT ? .62 : 1) / n;
        for (let i = 0; i < n; i++) {
            b.x += b.dx * k;
            if (b.x < 3 || b.x > 157) { b.x = b.x < 3 ? 3 : 157; b.dx *= -1; gb.som('rebate'); }
            if (acerta(...casa(b.x + Math.sign(b.dx) * 1.5, b.y))) { b.x -= b.dx * k; b.dx *= -1; }
            b.y += b.dy * k;
            if (b.y < TOPO + 3) { b.y = TOPO + 3; b.dy = Math.abs(b.dy); gb.som('rebate'); }
            if (acerta(...casa(b.x, b.y + Math.sign(b.dy) * 1.5))) { b.y -= b.dy * k; b.dy *= -1; }
            if (b.dy > 0 && b.y >= RY - 2 && b.y < RY + 4 && Math.abs(b.x - raq) < larga / 2 + 2) {
                const a = Math.max(-1, Math.min(1, (b.x - raq) / (larga / 2))) * 1.08;
                const s = Math.min(M.teto, Math.hypot(b.dx, b.dy) * 1.015);
                b.dx = Math.sin(a) * s; b.dy = -Math.cos(a) * s; b.y = RY - 2;
                seguidas = 0;
                gb.som('rebate');
            }
        }
        // Metal dos dois lados pode prender a bola num vaivém quase horizontal: devolve um pouco de altura.
        if (Math.abs(b.dy) < .22) b.dy = b.dy < 0 ? -.3 : .3;
        return b.y < 150;
    }

    function pega(k) {
        gb.som('item');
        gb.vibra(12);
        jogo.pontos += 50;
        if (k === 0) { larga = Math.min(48, M.larga * 1.5); largaT = 1500; }
        else if (k === 1) { const b = bolas.find(b => !b.presa) || bolas[0]; if (b.presa) lanca(b); for (const g of [-.5, .5]) bolas.push({ x: b.x, y: b.y, dx: b.dx * Math.cos(g) - b.dy * Math.sin(g), dy: b.dx * Math.sin(g) + b.dy * Math.cos(g) }); }
        else if (k === 2) tiroT = 900;
        else if (k === 3) lentoT = 900;
        else vidas = Math.min(9, vidas + 1);
    }

    jogo.mesa = () => ({ muro, vidas, restam, bolas, raq, larga });
    jogo.arrasta = dx => { raq += dx; limita(); };
    jogo.gesto = t => { if (t === 'toque') jogo.aperta('a'); };
    const limita = () => { raq = Math.max(2 + larga / 2, Math.min(158 - larga / 2, raq)); };
    jogo.aperta = b => {
        if (b !== 'a' && b !== 'up') return;
        const presa = bolas.find(b => b.presa);
        if (presa) { lanca(presa); aviso = 0; }
        else if (tiroT && !recarga) { tiros.push({ x: raq - larga / 2 + 2, y: RY }, { x: raq + larga / 2 - 2, y: RY }); recarga = 14; gb.som('tiro'); }
    };

    jogo.passo = () => {
        if (aviso) aviso--;
        if (recarga) recarga--;
        if (lentoT) lentoT--;
        if (tiroT) tiroT--;
        if (largaT && !--largaT) larga = M.larga;
        const v = gb.tem('b') ? 3.4 : 2.3;
        raq += ((gb.tem('right') ? 1 : 0) - (gb.tem('left') ? 1 : 0)) * v;
        if (gb.tem('a') && tiroT && !recarga) jogo.aperta('a');
        limita();
        bolas = bolas.filter(b => { if (b.presa) { b.x = raq; b.y = RY - 3; return true; } return rola(b); });
        caps = caps.filter(c => {
            c.y += .8;
            if (c.y > RY - 7 && c.y < RY + 3 && Math.abs(c.x + 5 - raq) < larga / 2 + 6) { pega(c.k); return false; }
            return c.y < 146;
        });
        tiros = tiros.filter(t => { t.y -= 3; return t.y > TOPO && !acerta(...casa(t.x, t.y)); });
        pedacos = pedacos.filter(p => { p.x += p.dx; p.y += p.dy += .12; return --p.t; });
        if (!restam) {
            jogo.pontos += 200;
            muro++;
            gb.som('vitoria');
            if (muro === MUROS.length) return void (jogo.fim = { vitoria: true, nota: 'TODOS OS MUROS!' });
            monta();
        } else if (!bolas.length) {
            gb.som('perde');
            gb.vibra([30, 40, 60]);
            if (!--vidas) jogo.fim = { nota: `MURO ${muro + 1}` };
            else poe();
        }
    };

    jogo.desenha = v => {
        v.limpa(0);
        for (let y = TOPO + 6; y < 144; y += 8) for (let x = y / 8 & 1 ? 4 : 8; x < 160; x += 8) v.ponto(x, y, 1);
        v.rect(0, 0, 160, TOPO, 3);
        v.texto(zeros(jogo.pontos, 5), 2, 2, 0);
        v.centro(`MURO ${muro + 1}`, 2, 1, 84);
        for (let i = 0; i < Math.min(vidas - 1, 4); i++) v.rect(152 - i * 8, 4, 6, 3, 0);
        v.rect(0, TOPO, 2, 133, 2); v.rect(158, TOPO, 2, 133, 2); v.rect(0, TOPO, 160, 2, 2);
        tijolos.forEach((l, j) => l.forEach((t, i) => {
            if (!t) return;
            const x = X0 + i * CW, y = Y0 + j * CH;
            v.rect(x, y, CW - 1, CH - 1, 3);
            if (t === 9) { v.trama(x + 1, y + 1, CW - 3, CH - 3, 0, 2); return; }
            v.rect(x + 1, y + 1, CW - 3, CH - 3, t === 5 ? 0 : t - 1);
            if (t === 5) { v.rect(x + 3, y + 2, CW - 7, CH - 5, 3); }
            else if (t > 1) v.rect(x + 1, y + 1, CW - 4, 1, t - 2);
        }));
        for (const c of caps) { v.rect(c.x, c.y, 11, 9, 3); v.texto(LETRAS[c.k], c.x + 2, c.y + 1, 0); }
        for (const t of tiros) v.rect(t.x, t.y, 1, 5, 3);
        for (const p of pedacos) v.rect(p.x, p.y, 2, 2, 2);
        const x = Math.round(raq - larga / 2);
        v.rect(x, RY, larga, 5, 3); v.rect(x + 1, RY + 1, larga - 2, 2, 1); v.rect(x + 4, RY + 1, larga - 8, 2, 0);
        if (tiroT) { v.rect(x + 1, RY - 2, 2, 3, 3); v.rect(x + larga - 3, RY - 2, 2, 3, 3); }
        for (const b of bolas) { v.disco(b.x - .5, b.y - .5, 1, 3); v.ponto(b.x - 1, b.y - 1, 0); }
        if (aviso && bolas[0]?.presa) { v.janela(36, 92, 88, 20); v.centro('A LANÇA', 99); }
    };
    monta();
    return jogo;
}

export default {
    id: 'tijolada', titulo: 'TIJOLADA', nome: 'Tijolada', recorde: 'game-boy:tijolada',
    texto: 'Rebata a bola e derrube oito muros. Pegue as cápsulas que caem.',
    comandos: [['◀ ▶', 'mover'], ['A', 'lançar e atirar'], ['B', 'correr']],
    gestos: 'arrasta',
    modos: [{ id: 'easy', nome: 'FÁCIL', texto: 'Bola calma, raquete larga' }, { id: 'normal', nome: 'NORMAL', texto: 'Bola rápida' }],
    musica: {
        bpm: 132, vozes: [
            { ganho: .028, corta: .6, notas: 'C5:2 E5:1 G5:1 E5:2 C5:2 D5:2 F5:1 A5:1 F5:2 D5:2 B4:2 D5:1 G5:1 D5:2 B4:2 C5:2 G4:2 C5:4 A4:2 C5:1 E5:1 C5:2 A4:2 F4:2 A4:1 C5:1 A4:2 F4:2 G4:2 B4:1 D5:1 F5:2 D5:2 C5:2 E5:2 C5:4' },
            { tipo: 'triangle', ganho: .08, corta: .5, notas: 'C3:2 G3:2 C3:2 G3:2 D3:2 A3:2 D3:2 A3:2 G2:2 D3:2 G2:2 D3:2 C3:2 G2:2 C3:4 A2:2 E3:2 A2:2 E3:2 F2:2 C3:2 F2:2 C3:2 G2:2 D3:2 G2:2 D3:2 C3:2 G2:2 C3:4' }
        ]
    },
    capa(v, t) {
        v.rect(0, 0, 160, 104, 1);
        for (let j = 0; j < 7; j++) for (let i = -1; i < 9; i++) {
            const x = i * 20 + (j & 1 ? 10 : 0), y = j * 9;
            if ((j > 4 && Math.abs(x - 66) < 26 + (j - 5) * 12)) continue;
            v.rect(x, y, 19, 8, 2); v.rect(x, y, 19, 1, 0); v.rect(x, y + 7, 19, 1, 3); v.rect(x + 18, y, 1, 8, 3);
        }
        v.rect(8, 12, 144, 28, 3); v.rect(10, 14, 140, 24, 0);
        v.letreiro('TIJOLADA', 19, 3, 1);
        const k = t % 80 / 80, s = k < .5 ? k * 2 : 2 - k * 2, x = 48 + k * 62, y = 88 - Math.sin(s * 1.57) * 30;
        v.disco(x, y, 4, 3); v.rect(x - 2, y - 2, 2, 2, 0);
        v.rect(60 + Math.sin(t / 25) * 18, 94, 44, 6, 3); v.rect(62 + Math.sin(t / 25) * 18, 95, 40, 2, 0);
    },
    cria
};
