// Regras, calendário, carreira, vida de César e dados da crônica do Gladiador. Sem navegador: node --test tests/gladiador-duelo.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { dataRomana, numeroDoDia, sorteio } from '../labs/gladiador/src/calculo.js';
import { ATRIBUTOS, cura, custo, jogosDoDia, LIBERA, LUTAS, multiplica, NIVEIS, pontos, sequencia, TRAJES } from '../labs/gladiador/src/carreira.js';
import { aplica, CAPITULOS, INICIO, LEGADOS } from '../labs/gladiador/src/cesar-vida.js';
import { CURIOSIDADES, EFEMERIDES, efemeride, ERAS, EVENTOS, governo, GOVERNOS, PERGUNTAS, PROVINCIAS, sobRoma } from '../labs/gladiador/src/historia-roma.js';
import { ALTO, LARGO, projeta } from '../labs/gladiador/src/mapa-roma.js';
import { CLASSES, criaDuelo, palmas, premio } from '../labs/gladiador/src/regras.js';

/** Jogador simples: avança, ataca com fôlego e defende parte dos golpes que vê chegar. */
function joga(opcoes, passo = 1 / 60) {
    const d = criaDuelo({ jogador: 'murmilo', rival: 'tracio', nivel: 2, semente: 7, ...opcoes });
    const r = sorteio(91);
    let espera = 0, visto = false, defende = false;
    for (let t = 0; d.fase === 'luta' && t < 300; t += passo) {
        const ameaca = d.B.estado === 'ataque' && !d.B.bateu;
        if (ameaca && !visto) defende = r() < 0.7;
        visto = ameaca;
        espera -= passo;
        const e = { mx: 0, my: 0, defende: ameaca && defende };
        if (!ameaca) {
            e.my = d.distancia() > d.A.c.alcance + 0.3 ? 1 : 0;
            if (!e.my && espera < 0 && d.A.folego > 25) { e.ataca = true; espera = 0.6; }
        }
        d.avanca(passo, e);
    }
    return d;
}

test('todo duelo termina com vencedor e valores dentro dos limites', () => {
    for (const jogador of Object.keys(CLASSES)) for (const rival of Object.keys(CLASSES)) {
        const d = joga({ jogador, rival });
        assert.equal(d.fase, 'fim', `${jogador} contra ${rival}`);
        assert.ok(['jogador', 'rival'].includes(d.vence));
        assert.ok(d.favor >= 0 && d.favor <= 100 && Number.isFinite(d.A.x + d.A.z + d.B.x + d.B.z));
        assert.ok(premio(d, 2) >= 0 && palmas(d) >= 0 && palmas(d) <= 3);
    }
});
test('a mesma semente repete a luta e o empate só vale quando o jogador dá o último golpe', () => {
    const a = joga({ semente: 33 }), b = joga({ semente: 33 });
    assert.deepEqual([a.vence, a.A.vida, a.favor], [b.vence, b.A.vida, b.favor]);
    assert.ok(['empate', 'rival'].includes(joga({ empate: true, nivel: 0 }).vence));
});
test('vigor carregado, favor inicial e melhorias chegam ao duelo', () => {
    const d = criaDuelo({ jogador: 'murmilo', rival: 'tracio', nivel: 1, semente: 1, vidaInicial: 20, favorInicial: 60, treino: multiplica({ vigor: NIVEIS }) });
    assert.equal(d.A.vida, 20);
    assert.equal(d.favor, 60);
    assert.ok(d.A.vidaMax > criaDuelo({ jogador: 'murmilo', rival: 'tracio', nivel: 1, semente: 1 }).A.vidaMax);
    assert.ok(cura(20, 100) > 20 && cura(100, 100) === 100);
});

test('a data romana segue a contagem inclusiva, inclusive no bissexto', () => {
    for (const [a, m, dia, diz] of [[2027, 0, 1, 'Kalendis Ianuariis'], [2027, 0, 2, 'ante diem IV Nonas Ianuarias'], [2027, 2, 14, 'pridie Idus Martias'], [2027, 2, 15, 'Idibus Martiis'], [2028, 1, 24, 'ante diem VI Kalendas Martias'], [2028, 1, 25, 'ante diem bis VI Kalendas Martias'], [2027, 11, 31, 'pridie Kalendas Ianuarias']])
        assert.equal(dataRomana(new Date(a, m, dia)), diz);
});
test('os jogos do dia são iguais para todos, mudam com a data e contam a sequência', () => {
    const dia = new Date(2027, 4, 10, 8), noite = new Date(2027, 4, 10, 23, 50);
    assert.deepEqual(jogosDoDia(dia), jogosDoDia(noite));
    assert.notDeepEqual(jogosDoDia(dia).lutas, jogosDoDia(new Date(2027, 4, 11)).lutas);
    for (let i = 0; i < 400; i++) {
        const j = jogosDoDia(new Date(2027, 0, 1 + i));
        assert.ok(j.modo && CLASSES[j.tipo] && ['coliseu', 'forum'].includes(j.lugar));
        assert.equal(new Set(j.lutas.map(l => l.nome)).size, 3);
        for (const l of j.lutas) assert.ok(CLASSES[l.tipoRival] && l.nivel >= 0 && l.nivel <= 10);
    }
    const hoje = new Date(2027, 2, 1);
    assert.equal(sequencia(numeroDoDia(new Date(2027, 1, 28)), 4, hoje), 5);
    assert.equal(sequencia(numeroDoDia(new Date(2027, 1, 27)), 4, hoje), 1);
    assert.equal(sequencia(numeroDoDia(hoje), 4, hoje), 4);
});
test('a carreira cresce em dificuldade e libera todas as classes', () => {
    for (let i = 1; i < LUTAS.length; i++) assert.ok(LUTAS[i].nivel > LUTAS[i - 1].nivel && LUTAS[i].ano >= LUTAS[i - 1].ano);
    assert.deepEqual(Object.keys(LIBERA).sort(), Object.keys(CLASSES).sort());
    assert.ok(Math.max(...Object.values(LIBERA)) < LUTAS.length);
    for (let n = 1; n < NIVEIS; n++) assert.ok(custo(n) > custo(n - 1));
    assert.ok(Object.values(multiplica({})).every(v => v === 1) && Object.keys(ATRIBUTOS).length === 5);
    assert.equal(new Set(TRAJES.map(t => t.id)).size, TRAJES.length);
    assert.ok(pontos(joga({ nivel: 0 }), 3) > 0);
});

test('as escolhas de César mantêm as forças entre 0 e 100 e sempre chegam a um legado', () => {
    const r = sorteio(5);
    const vistos = new Set();
    for (let n = 0; n < 4000; n++) {
        let f = { ...INICIO };
        let certas = 0;
        let mudou = false;
        for (const c of CAPITULOS) {
            assert.ok(c.opcoes.length >= 2 && c.opcoes.filter(o => o.h).length === 1, `${c.id} tem uma escolha histórica`);
            const livres = c.opcoes.filter(o => !o.custa || f.ouro >= o.custa);
            assert.ok(livres.length, `${c.id} sem saída`);
            const o = livres[Math.floor(r() * livres.length)];
            certas += Boolean(o.h);
            mudou = Boolean(o.muda);
            f = aplica(f, o.e || {});
            for (const v of Object.values(f)) assert.ok(v >= 0 && v <= 100);
        }
        vistos.add(LEGADOS.find(l => l.se(f, certas / CAPITULOS.length, mudou)).id);
    }
    assert.ok(vistos.size >= 3);
});

test('a linha do tempo está em ordem, dentro do mapa e com governante em cada ano', () => {
    for (let i = 1; i < EVENTOS.length; i++) assert.ok(EVENTOS[i].a > EVENTOS[i - 1].a, EVENTOS[i].t);
    for (let i = 1; i < GOVERNOS.length; i++) assert.ok(GOVERNOS[i][0] > GOVERNOS[i - 1][0], GOVERNOS[i][1]);
    for (const e of EVENTOS) {
        const [x, y] = projeta(e.l);
        assert.ok(x > 0 && x < LARGO && y > 0 && y < ALTO, e.t);
        assert.ok(governo(e.a) && e.a !== 0);
    }
    for (const e of ERAS) assert.ok(EVENTOS.some(x => x.a >= e.de && x.a < e.ate), e.nome);
    const regioes = a => PROVINCIAS.filter(p => sobRoma(p, a)).length;
    assert.equal(regioes(-753), 0);
    assert.ok(EVENTOS.every(e => regioes(e.a) <= regioes(117)), 'o auge é 117');
    assert.ok(regioes(476) < regioes(395) && regioes(1453) === 0);
});
test('curiosidades, perguntas e efemérides estão completas', () => {
    assert.equal(new Set(CURIOSIDADES.map(c => c.id)).size, CURIOSIDADES.length);
    for (const q of PERGUNTAS) assert.ok(q.o.length === 3 && new Set(q.o).size === 3 && q.x && q.p.includes('?'), q.p);
    for (const [m, d] of EFEMERIDES) assert.equal(new Date(2027, m - 1, d).getMonth(), m - 1);
    for (let i = 0; i < 366; i++) assert.ok(efemeride(new Date(2027, 0, 1 + i)).falta < 90);
});
