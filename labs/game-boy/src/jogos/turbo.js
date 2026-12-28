// TURBO GP
// · Campeonato de 4 corridas de 3 voltas contra 7 rivais. Terminar entre os 3 primeiros abre a próxima pista.
// · Pontos por chegada: 1000, 600, 400, 250, 150, 100, 50, 20. Vencer as quatro com folga soma o bônus de tempo.
// · Pista em perspectiva por linha: na linha y abaixo do horizonte, distância = 86 · K / (y − H) e meia largura cresce
//   na mesma razão. A curva é a soma das curvaturas da frente do carro até a linha.
// · Na curva o carro é puxado para fora por curvatura · velocidade²; fora do asfalto a máxima cai para 40%.
import { figura, zeros } from '../visor.js?v=1';

const H = 54, K = 9, FIM = 144;
const MODOS = { easy: { rival: .84, auto: true, puxa: .7 }, normal: { rival: .95, auto: false, puxa: 1 } };
const PONTOS = [1000, 600, 400, 250, 150, 100, 50, 20];
// Cada trecho: [comprimento, curvatura]. Positiva vira à direita.
const PISTAS = [
    { nome: 'SANTOS', tema: 'mar', t: [[260, 0], [150, .6], [160, 0], [120, -.8], [200, 0], [180, .4], [130, -.5]] },
    { nome: 'SERRA', tema: 'morro', t: [[180, 0], [140, 1], [70, 0], [130, -1.1], [120, 0], [100, .8], [100, -.8], [200, 0], [120, .5]] },
    { nome: 'CIDADE', tema: 'predio', t: [[200, 0], [80, 1.4], [120, 0], [80, 1.4], [220, 0], [90, -1.3], [90, 1.2], [140, 0]] },
    { nome: 'NOTURNO', tema: 'noite', t: [[160, 0], [130, -1.2], [60, 0], [90, 1.5], [150, 0], [70, -1.5], [70, 1.5], [70, -1.5], [180, 0], [140, .9]] }
];
const CARRO = figura(`
.....33333333333333.....
.....30000000000003.....
.....33333333333333.....
..........3333..........
.........322223.........
3333....32333323....3333
33333..3233333323..33333
333333332211112233333333
333333321133331123333333
333333321333333123333333
333333321333333123333333
33333332211111122333333.
3333...3333333333...3333`);
const PALMA = figura('....3..33... ..3.333..3.. .33333333.3. 3..333333... ..33.333.33. .3...33...3. .....33..... .....23..... .....23..... .....23..... .....23..... ....323.....');
const PLACA = figura('333333333333 300000000003 300033000003 300333000003 303333333303 300333000003 300033000003 333333333333 .....33..... .....33.....');
const POSTE = figura('.33333.. .3...33. 111...3. .....33. .....33. .....33. .....33. .....33. .....33. .....33. .....33.');

function cria(gb, modo, primeira = 0) {
    const M = MODOS[modo];
    const jogo = { pontos: 0, fim: null };
    let n = primeira, P, volta, pos, x, vel, rivais, estado, conta, t = 0, tempo = 0, desvio = 0, ceu = 0, chegada = 0, dir = 0, batida = 0, melhorVolta = 0, inicioVolta = 0;

    function abre() {
        P = PISTAS[n];
        volta = P.t.reduce((s, a) => s + a[0], 0);
        pos = 0; x = .45; vel = 0; tempo = 0; inicioVolta = 0; melhorVolta = 0; batida = 0;
        rivais = Array.from({ length: 7 }, (_, i) => ({ z: 14 + i * 13, x: i & 1 ? .45 : -.45, alvo: i & 1 ? .45 : -.45, v: M.rival * (1.52 + i * .035 + n * .03), atual: 0, fim: 0 }));
        estado = 'grade';
        conta = 210;
    }
    function curva(z) {
        z = ((z % volta) + volta) % volta;
        for (const [c, k] of P.t) { if (z < c) return k * Math.min(1, z / 22, (c - z) / 22); z -= c; }
        return 0;
    }
    const total = () => volta * 3;
    const lugar = () => 1 + rivais.filter(r => r.fim ? !chegada || r.fim < chegada : r.z > pos).length;
    jogo.corrida = () => ({ pos, vel, x, curva: curva(pos + 12), lugar: lugar(), rivais, estado });

    jogo.arrasta = dx => { if (estado === 'corre') x = Math.max(-1.7, Math.min(1.7, x + dx * .018)); };
    jogo.passo = () => {
        t++;
        if (estado === 'grade') {
            conta--;
            if (conta === 180 || conta === 120 || conta === 60) gb.som('largada', 0);
            if (!conta) { estado = 'corre'; gb.som('largada', 1); }
            return;
        }
        const corre = estado === 'corre';
        if (corre) tempo++;
        const max = Math.abs(x) > 1.08 ? .8 : 2;
        const acelera = corre && (gb.tem('a') || gb.tem('up') || (M.auto && !gb.tem('b') && !gb.tem('down')));
        if (corre && (gb.tem('b') || gb.tem('down'))) vel = Math.max(0, vel - .034);
        else if (acelera && vel < max) vel = Math.min(max, vel + .0125 * (1.25 - vel / 2.2));
        else vel = Math.max(0, vel - (vel > max ? .03 : .008));
        if (batida) batida--;
        dir = corre ? (gb.tem('right') ? 1 : 0) - (gb.tem('left') ? 1 : 0) : 0;
        const c = curva(pos + 3);
        x += dir * .031 * Math.min(1, vel / .7) - c * vel * vel * .0052 * M.puxa;
        x = Math.max(-1.7, Math.min(1.7, x));
        ceu += c * vel * .55;
        const antes = Math.floor(pos / volta);
        pos += vel * .5;
        if (corre && t % 5 === 0) gb.som('motor', vel / 2);
        if (Math.abs(x) > 1.08 && vel > .5 && t % 9 === 0) gb.som('trava');

        for (const r of rivais) {
            // Depois de abrir muita vantagem o rival alivia; muito atrás, aperta: a corrida fica disputada.
            const d = r.z - pos, elastico = d > 70 ? .93 : d < -60 ? 1.05 : 1, freia = 1 - Math.abs(curva(r.z + 6)) * .1;
            r.atual += (r.v * elastico * freia - r.atual) * .02;
            if (d > 0 && d < 16 && Math.abs(r.x - x) < .5 && gb.dado(50) === 0) r.alvo = r.x > 0 ? .1 : -.1;
            else if (gb.dado(240) === 0) r.alvo = (gb.sorte(1.3) - .65);
            for (const o of rivais) if (o !== r && o.z > r.z && o.z - r.z < 7 && Math.abs(o.x - r.x) < .42) r.alvo = o.x > 0 ? o.x - .6 : o.x + .6;
            r.x += Math.max(-.011, Math.min(.011, r.alvo - r.x));
            r.z += r.atual * .5;
            if (!r.fim && r.z >= total()) r.fim = tempo;
            if (corre && !batida && Math.abs(r.z - pos - 1) < 1.8 && Math.abs(r.x - x) < .44) {
                batida = 26;
                if (r.z > pos) { vel = Math.min(vel, r.atual * .72); r.z += .8; } else { r.atual *= .7; r.z = pos - 2.4; }
                x += r.x > x ? -.12 : .12;
                gb.som('bate');
                gb.vibra(30);
            }
        }
        if (corre && Math.floor(pos / volta) > antes) {
            const v = tempo - inicioVolta;
            inicioVolta = tempo;
            if (!melhorVolta || v < melhorVolta) melhorVolta = v;
            if (pos >= total()) {
                chegada = tempo;
                const l = lugar();
                estado = 'chega';
                conta = 230;
                jogo.ultimo = l;
                jogo.pontos += PONTOS[l - 1] + Math.max(0, Math.round((total() / .82 - tempo) / 6));
                gb.som(l < 4 ? 'vitoria' : 'fim');
                gb.anuncia(`Você chegou em ${l}º lugar.`);
            } else gb.som('nivel');
        }
        if (estado === 'chega' && !--conta) {
            if (jogo.ultimo > 3) jogo.fim = { nota: `${jogo.ultimo}º EM ${P.nome}`.replace('º', '.') };
            else if (++n === PISTAS.length) { n--; jogo.fim = { vitoria: true, nota: 'CAMPEONATO!' }; }
            else { chegada = 0; abre(); }
        }
    };

    function paisagem(v) {
        const d = Math.round(ceu * 4), noite = P.tema === 'noite';
        v.rect(0, 9, 160, H - 9, noite ? 3 : 0);
        if (noite) for (let i = 0; i < 30; i++) v.ponto(((i * 53 - d * .3) % 160 + 160) % 160, 11 + i * 17 % 32, 1);
        const dx = p => ((p - d) % 200 + 200) % 200 - 30;
        if (P.tema === 'mar') {
            v.disco(dx(120), 24, 7, 1); v.rect(0, H - 6, 160, 6, 1); for (let i = 0; i < 9; i++) v.rect(dx(i * 22), H - 5 + i % 3 * 2, 9, 1, 0);
            for (const [p, w, h] of [[20, 34, 9], [44, 26, 13], [150, 40, 8]]) for (let j = 0; j < h; j++) { const k = Math.sqrt(1 - ((h - j) / h) ** 2) * w / 2; v.rect(dx(p) - k, H - 6 - h + j, k * 2, 1, 2); }
        } else if (P.tema === 'morro') for (const [p, h, q] of [[10, 26, 1], [60, 34, 1], [120, 28, 1], [170, 32, 1], [36, 17, 2], [92, 20, 2], [150, 16, 2]]) for (let j = 0; j < h; j++) v.rect(dx(p) - j * 1.1, H - h + j, j * 2.2, 1, q);
        else for (let i = 0; i < 13; i++) {
            const h = 12 + i * 29 % 23, a = dx(i * 16);
            v.rect(a, H - h, 13, h, noite ? 2 : i % 2 ? 2 : 1);
            for (let j = 3; j < h - 2; j += 5) for (const k of [2, 6, 10]) if ((i * 7 + j + k) % 3) v.rect(a + k, H - h + j, 2, 2, noite ? 0 : i % 2 ? 0 : 3);
        }
        v.rect(0, H - 1, 160, 1, 3);
    }

    jogo.desenha = v => {
        const noite = P.tema === 'noite';
        paisagem(v);
        // De baixo para cima: soma a curvatura e guarda o centro de cada linha.
        const centro = new Float32Array(FIM), dist = new Float32Array(FIM), treme = Math.abs(x) > 1.08 && vel > .4 ? (t & 1) : 0;
        let cx = 80, d = 0, antes = K * .55;
        for (let y = FIM - 1; y >= H; y--) {
            const z = K * (FIM - H) / (y - H + .7) * .62;
            d += curva(pos + z) * (z - antes) * .05 * Math.min(1, 1);
            antes = z;
            const p = (y - H + .7) / (FIM - H), w = p * 84 + 2;
            cx = 80 - x * w * .84 + d * p * 34;
            centro[y] = cx; dist[y] = z;
            const faixa = Math.floor((pos + z) / 5) & 1, a = Math.round(cx - w), b = Math.round(cx + w), zebra = Math.max(1, Math.round(w * .09));
            v.rect(0, y, 160, 1, noite ? 2 : faixa ? 1 : 0);
            if (noite && faixa) for (let i = y & 1; i < 160; i += 4) v.ponto(i, y, 3);
            v.rect(a, y, b - a, 1, noite ? 3 : faixa ? 2 : 2);
            v.rect(a, y, zebra, 1, faixa ? 0 : 3); v.rect(b - zebra, y, zebra, 1, faixa ? 0 : 3);
            if (Math.floor((pos + z) / 4) & 1) v.rect(cx - w * .015, y, Math.max(1, w * .03), 1, noite ? 1 : 0);
            // Linha de chegada quadriculada.
            const q = ((pos + z) % volta + volta) % volta;
            if (q < 2.4) for (let i = a; i < b; i += Math.max(2, w * .12)) v.rect(i, y, Math.max(1, w * .06), 1, 0);
        }
        const tela = z => { const y = H - .7 + K * (FIM - H) * .62 / z; const i = Math.max(H, Math.min(FIM - 1, Math.round(y))); return { y, p: (y - H + .7) / (FIM - H), c: centro[i] }; };
        // Objetos do mais longe para o mais perto.
        const objs = [];
        const passo = P.tema === 'predio' || noite ? 14 : 18;
        for (let i = Math.floor(pos / passo) + 9; i > Math.floor(pos / passo); i--) {
            const z = i * passo - pos;
            if (z > 6 && z < 150) for (const l of [-1, 1]) objs.push({ z, x: l * 1.42, k: Math.abs(curva(i * passo + 26)) > .5 && i % 2 ? 'placa' : P.tema === 'mar' || P.tema === 'morro' ? 'palma' : 'poste', l });
        }
        rivais.forEach((r, i) => { const z = r.z - pos + 6.2; if (z > 4.2 && z < 150) objs.push({ z, x: r.x * .84, k: 'carro', i }); });
        objs.sort((a, b) => b.z - a.z);
        const meu = { w: 40, h: 22, y: 119 };
        let desenhou = false;
        const eu = () => {
            desenhou = true;
            const px = 80 - meu.w / 2 + dir * 3 + (batida ? (batida & 2 ? 2 : -2) : 0), py = meu.y + treme;
            v.rect(px + 3, py + meu.h - 1, meu.w - 6, 2, 3);
            v.escala(CARRO, px, py, meu.w, meu.h);
            if (vel > .2 && t & 2) { v.rect(px + 3, py + 13, 5, 1, 1); v.rect(px + meu.w - 8, py + 13, 5, 1, 1); }
        };
        for (const o of objs) {
            if (o.z < 6 && !desenhou) eu();
            const s = tela(o.z), w = s.p * 84 + 2, ox = s.c + o.x * w;
            if (o.k === 'carro') { const l = Math.max(3, s.p * 50), a = l * .55; v.escala(CARRO, ox - l / 2, s.y - a, l, a, l < 6 ? 3 : -1); if (l > 12) v.rect(ox - l * .13, s.y - a * .42, l * .26, Math.max(1, a * .16), o.i % 3); }
            else {
                const f = { placa: PLACA, palma: PALMA, poste: POSTE }[o.k], h = s.p * (o.k === 'placa' ? 46 : 78), l = h * f.w / f.h;
                if (h > 3) v.escala(f, ox - (o.k === 'poste' && o.l > 0 ? l : l / 2), s.y - h, l, h, noite && o.k === 'poste' ? 1 : -1);
            }
        }
        if (!desenhou) eu();
        v.rect(0, 0, 160, 9, 3);
        v.texto(`${estado === 'chega' ? jogo.ultimo : lugar()}/8`, 2, 1, 0);
        v.texto(`V${Math.min(3, Math.floor(pos / volta) + 1)}`, 36, 1, 1);
        const s = tempo / 60; v.texto(`${Math.floor(s / 60)}:${zeros(s % 60, 2)}`, 62, 1, 0);
        v.direita(`${Math.round(vel * 155)}KM`, 159, 1, 1);
        if (estado === 'grade') {
            v.janela(28, 14, 104, 34); v.centro(P.nome, 21);
            for (let i = 0; i < 3; i++) { v.disco(60 + i * 20, 37, 5, 3); v.disco(60 + i * 20, 37, 3, conta < 180 - i * 60 ? 0 : 2); }
        } else if (estado === 'chega') {
            v.janela(20, 16, 120, 40);
            v.centro(`${jogo.ultimo}. LUGAR`, 23); v.centro(`+${PONTOS[jogo.ultimo - 1]}`, 35, 2);
            v.centro(jogo.ultimo < 4 ? (n < 3 ? 'CLASSIFICADO' : 'CAMPEÃO!') : 'ELIMINADO', 46);
        }
    };
    abre();
    return jogo;
}

export default {
    id: 'turbo', titulo: 'TURBO GP', nome: 'Turbo GP', recorde: 'game-boy:turbo',
    texto: 'Quatro pistas, três voltas cada. Chegue entre os três primeiros para seguir.',
    comandos: [['◀ ▶', 'virar'], ['A', 'acelerar'], ['B', 'frear']],
    gestos: 'arrasta',
    modos: [{ id: 'easy', nome: 'FÁCIL', texto: 'Acelera sozinho' }, { id: 'normal', nome: 'NORMAL', texto: 'Você acelera e os rivais apertam' }],
    musicaCapa: {
        bpm: 150, vozes: [
            { ganho: .03, corta: .55, notas: 'E4:1 E4:1 G4:2 E4:1 E4:1 A4:2 E4:1 E4:1 B4:2 A4:2 G4:2 E4:1 E4:1 G4:2 E4:1 E4:1 A4:2 D5:2 B4:2 G4:2 E4:2 C4:1 C4:1 E4:2 C4:1 C4:1 G4:2 D4:1 D4:1 F#4:2 D4:1 D4:1 A4:2 B4:2 G4:2 E4:2 B3:2 E4:4 R:4' },
            { tipo: 'triangle', ganho: .085, corta: .6, notas: 'E2:2 E3:2 E2:2 E3:2 E2:2 E3:2 E2:2 E3:2 E2:2 E3:2 E2:2 E3:2 E2:2 E3:2 E2:2 E3:2 C2:2 C3:2 C2:2 C3:2 D2:2 D3:2 D2:2 D3:2 E2:2 E3:2 E2:2 E3:2 E2:4 R:4' }
        ]
    },
    capa(v, t) {
        v.rect(0, 0, 160, 104, 0);
        for (const [x, h, q] of [[20, 26, 1], [70, 34, 1], [130, 28, 1], [44, 16, 2], [104, 18, 2]]) for (let j = 0; j < h; j++) v.rect(x - j * 1.1, 62 - h + j, j * 2.2, 1, q);
        for (let y = 62; y < 104; y++) { const p = (y - 61) / 43, f = Math.floor(9 / p + t * .25) & 1; v.rect(0, y, 160, 1, f ? 1 : 0); v.rect(80 - p * 70, y, p * 140, 1, 2); v.rect(80 - p * 70, y, 1 + p * 7, 1, f ? 0 : 3); v.rect(79 + p * 63, y, 1 + p * 7, 1, f ? 0 : 3); if (f) v.rect(79, y, 1 + p * 2, 1, 0); }
        v.rect(8, 8, 144, 26, 3); v.letreiro('TURBO GP', 13, 0, 2);
        v.escala(CARRO, 54 + Math.sin(t / 22) * 12, 74, 52, 28);
    },
    cria
};
