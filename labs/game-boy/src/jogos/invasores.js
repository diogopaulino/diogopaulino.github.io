// INVASORES
// · 40 naves descem em bloco. O passo delas acelera conforme caem: espera = 2 + (vivas / 40) · base quadros.
// · Pontos: fileira de cima 30, do meio 20, de baixo 10. O disco que cruza o alto vale 50, 100 ou 150.
// · As barreiras perdem os pontos onde são atingidas. Se uma nave chega ao chão, a base cai.
// · Cada onda começa uma linha mais baixo (até a quarta) e atira mais.
import { figura, zeros } from '../visor.js?v=1';

const TOPO = 10, CHAO = 134;
const MODOS = { easy: { tiros: 3, vidas: 4, base: 40, fogo: .010 }, normal: { tiros: 1, vidas: 3, base: 32, fogo: .018 } };
const NAVES = [
    ['...33... ..3333.. .333333. 33.33.33 33333333 ..3..3.. .3.33.3. 3.3..3.3', '...33... ..3333.. .333333. 33.33.33 33333333 .3.33.3. 3......3 .3....3.'],
    ['..3.....3.. ...3...3... ..3333333.. .33.333.33. 33333333333 3.3333333.3 3.3.....3.3 ...33.33...', '..3.....3.. 3..3...3..3 3.3333333.3 333.333.333 33333333333 .333333333. ..3.....3.. .3.......3.'],
    ['...3333... .33333333. 3333333333 333..33..3 3333333333 ..33..33.. .33.33.33. 33......33', '...3333... .33333333. 3333333333 3..33..333 3333333333 ...3..3... ..3.33.3.. ...3..3...']
].map(p => p.map(figura));
const BASE = figura('.....3..... ....333.... ....323.... .333333333. 33222222233 33333333333 33333333333');
const DISCO = figura('.....333333..... ...3333333333... ..333333333333.. .33.33.33.33.33. 3333333333333333 ..333..33..333.. ...3........3...');
const ESTOURO = figura('...3..3... 3...33...3 .3..33..3. ...3..3... 33......33 ...3..3... .3..33..3. 3...33...3');

function cria(gb, modo) {
    const M = MODOS[modo];
    const jogo = { pontos: 0, fim: null };
    let onda = 0, vidas = M.vidas, naves, ox, oy, dir, relogio, quadro, compasso = 0, x = 74, tiros = [], bombas = [], disco = null, escudos, estouros = [], morto = 0, aviso = 80, proximo = 900;

    function monta() {
        naves = [];
        for (let l = 0; l < 5; l++) for (let c = 0; c < 8; c++) naves.push({ c, l, k: l === 0 ? 0 : l < 3 ? 1 : 2 });
        ox = 12; oy = TOPO + 14 + Math.min(onda, 4) * 6; dir = 1; relogio = 30; quadro = 0; tiros = []; bombas = []; aviso = 80;
        escudos = Array.from({ length: 4 }, (_, i) => {
            const e = { x: 14 + i * 37, y: 108, p: new Uint8Array(20 * 12) };
            for (let b = 0; b < 12; b++) for (let a = 0; a < 20; a++) if (a + b >= 3 && 19 - a + b >= 3 && !(b > 7 && a > 5 && a < 14)) e.p[b * 20 + a] = 1;
            return e;
        });
    }
    const nx = n => ox + n.c * 15 + (n.k ? 0 : 1), ny = n => oy + n.l * 11;

    function escudo(px, py, raio) {
        for (const e of escudos) {
            const a = Math.floor(px - e.x), b = Math.floor(py - e.y);
            if (a < 0 || a > 19 || b < 0 || b > 11 || !e.p[b * 20 + a]) continue;
            for (let j = -raio; j <= raio; j++) for (let i = -raio; i <= raio; i++) if (a + i >= 0 && a + i < 20 && b + j >= 0 && b + j < 12 && (Math.abs(i) + Math.abs(j) < raio + gb.dado(2))) e.p[(b + j) * 20 + a + i] = 0;
            return true;
        }
        return false;
    }

    function cai() {
        morto = 90;
        gb.som('explode');
        gb.vibra([40, 40, 80]);
        bombas = [];
        vidas--;
    }

    function marcha() {
        const xs = naves.map(nx);
        quadro ^= 1;
        gb.som('marcha', compasso++ & 3);
        if ((dir > 0 && Math.max(...xs) + 11 >= 156) || (dir < 0 && Math.min(...xs) <= 4)) { oy += 4; dir *= -1; } else ox += dir * 2;
        const fundo = Math.max(...naves.map(ny)) + 8;
        if (fundo > 108) for (const n of naves) for (const e of escudos) if (ny(n) + 8 > e.y) for (let i = 0; i < 11; i++) for (let j = 0; j < 8; j++) { const a = nx(n) + i - e.x, b = ny(n) + j - e.y; if (a >= 0 && a < 20 && b >= 0 && b < 12) e.p[b * 20 + a] = 0; }
        if (fundo >= CHAO - 8) { vidas = 0; morto = 60; gb.som('explode'); }
    }

    jogo.campo = () => ({ onda, vidas, x, bombas, alvos: naves.map(n => ({ x: nx(n) + 5, y: ny(n) + 4 })) });
    jogo.arrasta = dx => { if (!morto) x = Math.max(3, Math.min(146, x + dx)); };
    jogo.gesto = t => { if (t === 'toque') jogo.aperta('a'); };
    jogo.aperta = b => {
        if ((b !== 'a' && b !== 'up' && b !== 'b') || morto || tiros.length >= M.tiros) return;
        tiros.push({ x: x + 5, y: CHAO - 9 });
        aviso = 0;
        gb.som('tiro');
    };

    jogo.passo = () => {
        if (aviso) aviso--;
        estouros = estouros.filter(e => --e.t);
        if (morto) {
            if (--morto) return;
            if (vidas <= 0) return void (jogo.fim = { nota: `ONDA ${onda + 1}` });
            x = 74;
        }
        x = Math.max(3, Math.min(146, x + ((gb.tem('right') ? 1 : 0) - (gb.tem('left') ? 1 : 0)) * 1.6));
        if (gb.tem('a') && M.tiros > 1 && !tiros.some(t => t.y > 92)) jogo.aperta('a');
        if (--relogio <= 0) { marcha(); relogio = 2 + naves.length / 40 * (M.base - Math.min(onda, 6) * 2); }
        if (!disco && --proximo <= 0) { const d = gb.sorte() < .5 ? 1 : -1; disco = { x: d > 0 ? -16 : 160, d }; }
        if (disco) {
            disco.x += disco.d * .7;
            if (Math.round(disco.x) % 9 === 0) gb.som('bonus');
            if (disco.x < -18 || disco.x > 162) { disco = null; proximo = 1100 + gb.dado(500); }
        }
        tiros = tiros.filter(t => {
            for (let i = 0; i < 2; i++) {
                t.y -= 2;
                if (t.y < TOPO + 1) return false;
                if (escudo(t.x, t.y, 2)) return false;
                if (disco && t.y < TOPO + 10 && t.x >= disco.x && t.x < disco.x + 16) {
                    const p = [50, 100, 150][gb.dado(3)];
                    jogo.pontos += p; estouros.push({ x: disco.x, y: TOPO + 2, t: 50, p }); disco = null; proximo = 1100; gb.som('item');
                    return false;
                }
                const n = naves.find(n => t.x >= nx(n) && t.x < nx(n) + (n.k ? 11 : 8) && t.y >= ny(n) && t.y < ny(n) + 8);
                if (n) {
                    naves.splice(naves.indexOf(n), 1);
                    jogo.pontos += [30, 20, 10][n.k];
                    estouros.push({ x: nx(n), y: ny(n), t: 12 });
                    gb.som('pisa');
                    return false;
                }
            }
            return true;
        });
        if (naves.length && bombas.length < 2 + Math.min(onda, 3) && gb.sorte() < M.fogo * (1 + onda * .2)) {
            // Só atira quem está embaixo na coluna; uma vez em três, a coluna logo acima do jogador.
            const cols = [...new Set(naves.map(n => n.c))], perto = cols.slice().sort((a, b) => Math.abs(ox + a * 15 - x) - Math.abs(ox + b * 15 - x))[0];
            const c = gb.dado(3) ? cols[gb.dado(cols.length)] : perto, n = naves.filter(n => n.c === c).sort((a, b) => b.l - a.l)[0];
            bombas.push({ x: nx(n) + 5, y: ny(n) + 9, t: 0 });
        }
        bombas = bombas.filter(b => {
            b.y += 1.1 + Math.min(onda, 5) * .08; b.t++;
            if (b.y > CHAO) return false;
            if (escudo(b.x, b.y + 3, 2)) return false;
            if (b.y > CHAO - 9 && b.x >= x && b.x <= x + 11) { cai(); return false; }
            return true;
        });
        if (!naves.length) { onda++; jogo.pontos += 100; gb.som('nivel'); gb.anuncia(`Onda ${onda + 1}.`); monta(); }
    };

    jogo.desenha = v => {
        v.limpa(0);
        for (let i = 0; i < 26; i++) v.ponto(i * 61 % 160, TOPO + 4 + i * 37 % 116, 1);
        v.rect(0, 0, 160, TOPO, 3);
        v.texto(zeros(jogo.pontos, 5), 2, 1, 0);
        v.centro(`ONDA ${onda + 1}`, 1, 1, 84);
        for (let i = 0; i < Math.min(vidas - 1, 3); i++) { v.rect(147 - i * 12, 5, 9, 3, 0); v.rect(151 - i * 12, 3, 1, 2, 0); }
        if (disco) v.figura(DISCO, disco.x, TOPO + 2);
        for (const n of naves) v.figura(NAVES[n.k][quadro], nx(n), ny(n), { cor: n.k === 1 ? 2 : 3 });
        for (const e of estouros) e.p ? v.texto(e.p, Math.max(2, Math.min(134, e.x - 4)), e.y) : v.figura(ESTOURO, e.x, e.y);
        for (const e of escudos) for (let b = 0; b < 12; b++) for (let a = 0; a < 20; a++) if (e.p[b * 20 + a]) v.ponto(e.x + a, e.y + b, 2);
        for (const t of tiros) v.rect(t.x, t.y, 1, 5, 3);
        for (const b of bombas) for (let i = 0; i < 5; i++) v.ponto(b.x + ((i + (b.t >> 2)) & 2 ? 1 : 0), b.y + i, 3);
        if (morto && vidas >= 0) { if (morto & 4) v.figura(ESTOURO, x, CHAO - 8); } else v.figura(BASE, x, CHAO - 7);
        v.rect(0, CHAO, 160, 1, 3); v.trama(0, CHAO + 1, 160, 9, 1, 2);
        if (aviso) { v.janela(36, 78, 88, 20); v.centro(`ONDA ${onda + 1}`, 85); }
    };
    monta();
    return jogo;
}

export default {
    id: 'invasores', titulo: 'INVASORES', nome: 'Invasores', recorde: 'game-boy:invasores',
    texto: 'Derrube a frota antes que ela chegue ao chão e proteja-se atrás das barreiras.',
    comandos: [['◀ ▶', 'mover'], ['A', 'atirar']],
    gestos: 'arrasta',
    modos: [{ id: 'easy', nome: 'FÁCIL', texto: 'Três tiros por vez e quatro vidas' }, { id: 'normal', nome: 'NORMAL', texto: 'Um tiro por vez, como no fliperama' }],
    capa(v, t) {
        v.rect(0, 0, 160, 104, 3);
        for (let i = 0; i < 46; i++) v.ponto((i * 61 + (t >> 2) * (1 + i % 3)) % 160, i * 37 % 104, 1 + i % 2);
        v.letreiro('INVASORES', 14, 0, 2);
        const q = t >> 4 & 1, sx = Math.round(Math.sin(t / 30) * 8);
        for (let l = 0; l < 3; l++) for (let c = 0; c < 6; c++) v.figura(NAVES[l][q], 26 + c * 19 + sx, 42 + l * 14, { cor: l === 1 ? 1 : 0 });
        v.figura(BASE, 74, 92, { cor: 0 });
        const y = 90 - t * 2 % 60; v.rect(79, y, 1, 6, 0);
    },
    cria
};
