import assert from 'node:assert/strict';
import { FILMES, LANCAMENTO, GENEROS } from '../labs/locadora-1994/src/filmes.js';
import { ALTERNATIVA, CLIENTES, PEDIDOS, avalia } from '../labs/locadora-1994/src/pedidos.js';
import { FALAS } from '../labs/locadora-1994/src/falas.js';

// Acervo
assert.equal(new Set(FILMES.map((f) => f.id)).size, 48);
for (const g of Object.keys(GENEROS)) assert.equal(FILMES.filter((f) => f.g === g).length, 8, g);
assert.equal(LANCAMENTO.id, 'viaduto');

// Todo pedido tem saída, e nenhum é tão aberto que qualquer caixa sirva
for (const [quem, lista] of Object.entries(PEDIDOS)) {
    lista.forEach((p, i) => {
        const notas = FILMES.map((f) => avalia(p, f).nota);
        const ama = notas.filter((n) => n === 2).length;
        const serve = notas.filter((n) => n > 0).length;
        if (process.env.VER) console.log(quem, i, `ama ${ama}, serve ${serve}:`, FILMES.filter((f) => avalia(p, f).nota === 2).map((f) => f.id).join(' '));
        assert.ok(ama >= 1, `${quem} ${i} não tem filme ideal`);
        assert.ok(serve <= 14, `${quem} ${i} aceita ${serve} filmes`);
        for (const f of FILMES) {
            const { nota, motivo } = avalia(p, f);
            if (!nota) assert.ok(FALAS[quem][motivo], `${quem} sem fala para ${motivo}`);
        }
    });
}
assert.ok(FILMES.some((f) => avalia({ lancamento: true, serve: ALTERNATIVA }, f).nota === 2));
assert.equal(avalia({ lancamento: true, serve: ALTERNATIVA }, LANCAMENTO).nota, 2);

// Falas completas
const grupos = Object.keys(FALAS.dirce);
for (const quem of Object.keys(CLIENTES)) assert.deepEqual(Object.keys(FALAS[quem]), grupos, quem);
console.log('locadora: acervo, pedidos e falas ok');

// Parede: 48 caixas dentro da imagem, sem encavalar
const { VISTAS, lugar, projeta } = await import('../labs/locadora-1994/src/layout.js');
const larga = VISTAS.parede.caixa[0];
FILMES.forEach((f, i) => {
    const [x, y, z] = lugar(i);
    const [a] = projeta('parede', [x - larga / 2, y, z]);
    const [b, , fundo] = projeta('parede', [x + larga / 2, y, z]);
    assert.ok(a > .02 && b < .98 && fundo > 1.5);
    if (i % 2) assert.ok(a > projeta('parede', [lugar(i - 1)[0] + larga / 2, y, z])[0]);
});

// Noites inteiras: quem lê a caixa vai bem, quem chuta vai mal, e o caixa sempre fecha
const { ABRE, FECHA, Noite, PRECO } = await import('../labs/locadora-1994/src/noite.js');
function sorteio(a) {
    return () => {
        a = (a + 0x6D2B79F5) | 0;
        let t = Math.imul(a ^ (a >>> 15), 1 | a);
        t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}
function noite(semente, atento) {
    const random = sorteio(semente);
    const n = new Noite(random);
    assert.equal(n.visitas.length, 12);
    assert.ok(n.visitas.findIndex((v) => v.devolve?.fita === 'viaduto') < n.visitas.findIndex((v) => v.dobro));
    assert.ok(n.visitas.findIndex((v) => v.dobro) < n.visitas.findIndex((v) => v.reserva));
    let caixa = 0;
    for (let v = n.proxima(); v; v = n.proxima()) {
        if (v.devolve) {
            assert.equal(n.fitas[v.devolve.fita], 'alugada');
            const r = n.recebe(atento ? { rebobinar: !v.devolve.rebobinada, dias: v.devolve.atraso } : { rebobinar: random() < .5, dias: Math.floor(random() * 3) });
            caixa += r.entra;
            if (atento) assert.notEqual(r.fala, 'injusto');
            n.rebobina(v.devolve.fita);
        }
        let levou = false;
        if (v.pedido) {
            const loja = [...FILMES, ...(n.fitas.viaduto === 'loja' && (v.reserva || !atento) ? [LANCAMENTO] : [])].filter((f) => n.fitas[f.id] === 'loja');
            const bons = loja.filter((f) => avalia(v.pedido, f).nota).sort((a, b) => avalia(v.pedido, b).nota - avalia(v.pedido, a).nota);
            assert.ok(bons.length, `${v.quem} ficou sem opção na semente ${semente}`);
            for (let foi = false; !levou && !foi;) {
                const fm = atento ? bons[0] : loja[Math.floor(random() * loja.length)];
                const r = n.indica(fm);
                if (r.nota) {
                    caixa += n.aluga(fm);
                    levou = true;
                }
                foi = r.foi;
            }
        }
        const nota = n.encerra(60, levou);
        assert.ok(nota >= 0 && nota <= 3);
    }
    assert.equal(n.caixa, caixa);
    assert.ok(n.minutos > ABRE && n.minutos <= FECHA);
    return n.fechamento();
}
const media = (atento) => Array.from({ length: 400 }, (_, i) => noite(i + 1, atento)).reduce((s, r) => [s[0] + r.estrelas / 400, s[1] + r.caixa / 400], [0, 0]);
const [bem, mal] = [media(true), media(false)];
console.log(`locadora: atento ${bem.map((v) => v.toFixed(1)).join(' estrelas, R$ ')}; no chute ${mal.map((v) => v.toFixed(1)).join(' estrelas, R$ ')}`);
assert.ok(bem[0] > 4.5 && mal[0] < 2.5 && bem[1] > mal[1]);
assert.equal(PRECO.catalogo, 2);
