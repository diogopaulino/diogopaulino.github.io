import assert from 'node:assert/strict';
import { DECK, GOAL, Match, handWinner, manilhaOf, power, team, trickWinner } from '../labs/truco/src/engine.js';
import { Mind, chance } from '../labs/truco/src/ai.js';

function seeded(a) {
    return () => {
        a = (a + 0x6D2B79F5) | 0;
        let t = Math.imul(a ^ (a >>> 15), 1 | a);
        t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}

// Baralho e manilhas
assert.equal(new Set(DECK).size, 40);
assert.equal(manilhaOf('3o'), '4');
assert.equal(manilhaOf('7p'), 'Q');
assert.equal(manilhaOf('Jc'), 'K');
assert.ok(power('4p', '4') > power('4c', '4') && power('4c', '4') > power('4e', '4') && power('4e', '4') > power('4o', '4') && power('4o', '4') > power('3p', '4'));
assert.ok(power('Jo', '4') > power('Qo', '4'));

// Vazas
const trick = (...cards) => cards.map((card, seat) => ({ seat, card }));
assert.deepEqual(trickWinner(trick('3o', '3p', '5o', '6o'), '7'), { team: null, seat: null });
assert.deepEqual(trickWinner(trick('3o', '2p', '3c', '6o'), '7'), { team: 0, seat: 0 });
assert.deepEqual(trickWinner(trick('3o', '7o', '3c', '7e'), '7'), { team: 1, seat: 3 });

// Empates
assert.equal(handWinner([0]), undefined);
assert.equal(handWinner([0, 0]), 0);
assert.equal(handWinner([null, 1]), 1);
assert.equal(handWinner([1, null]), 1);
assert.equal(handWinner([null, null]), undefined);
assert.equal(handWinner([0, 1]), undefined);
assert.equal(handWinner([0, 1, null]), 0);
assert.equal(handWinner([null, null, 0]), 0);
assert.equal(handWinner([null, null, null]), 'empate');

// Pedidos
let m = new Match({ dealer: 3 });
m.deal();
assert.equal(m.hand.turn, 0);
assert.ok(m.canCall(0) && !m.canCall(1) && !m.canCall(2));
m.call(0);
assert.ok(!m.canPlay(0) && !m.canCall(2) && m.canCall(1));
m.call(3);
assert.equal(m.hand.value, 3);
assert.equal(m.hand.pending.to, 6);
m.respond(false);
assert.deepEqual(m.score, [0, 3]);
m.deal();
assert.equal(m.hand.turn, 1);
m.call(1);
m.respond(true);
assert.equal(m.hand.value, 3);
assert.ok(!m.canCall(1));
m = new Match({ score: [9, 2], dealer: 3 });
m.deal();
m.call(0);
m.respond(true);
m.play(0, m.hand.cards[0][0]);
assert.ok(m.canCall(1), 'a dupla atrás ainda pode pedir seis');

// Onze e ferro
m = new Match({ score: [11, 4], dealer: 3 });
m.deal();
assert.equal(m.hand.kind, 'onze');
assert.ok(!m.canPlay(0) && !m.canCall(0));
m.decide(false);
assert.deepEqual(m.score, [11, 5]);
m = new Match({ score: [11, 4], dealer: 3 });
m.deal();
m.decide(true);
assert.equal(m.hand.value, 3);
assert.ok(m.canPlay(0) && !m.canCall(0));
m = new Match({ score: [11, 11], dealer: 3 });
m.deal();
assert.equal(m.hand.kind, 'ferro');
assert.ok(m.canPlay(0) && !m.canCall(0));

// A IA não usa a mão alheia: trocar as cartas escondidas não muda a conta
{
    const a = new Match({ random: seeded(5), dealer: 3 });
    a.deal();
    const b = structuredClone(a.hand);
    [b.cards[1], b.cards[2], b.cards[3]] = [b.cards[3], b.cards[1], b.cards[2]];
    assert.equal(chance(a.hand, 0, { sims: 200, random: seeded(1) }), chance(b, 0, { sims: 200, random: seeded(1) }));
}

// Sinal do parceiro muda a conta
{
    const a = new Match({ random: seeded(8), dealer: 3 });
    a.deal([...'4o 5o 6o 4e 5e 6e 4c 5c 6c 4p 5p 6p'.split(' '), '7o', ...DECK]);
    const base = chance(a.hand, 0, { sims: 1500, random: seeded(2) });
    const told = chance(a.hand, 0, { sims: 1500, random: seeded(2), hints: { 2: { card: 'Qp', trust: 1 } } });
    assert.ok(told > base + .15, `sinal de zap: ${base} → ${told}`);
}

// Partidas inteiras da máquina contra ela mesma
function game(seed, levels) {
    const random = seeded(seed);
    const match = new Match({ random, dealer: Math.floor(random() * 4) });
    const minds = levels.map((l) => new Mind(l, random));
    let calls = 0;
    let ran = 0;
    for (let hands = 0; match.winner === null; hands++) {
        assert.ok(hands < 200, 'partida não termina');
        const h = match.deal();
        minds.forEach((x) => x.reset());
        if (h.deciding !== null) match.decide(minds[h.deciding].playEleven(match, h.deciding));
        while (!h.over) {
            const seat = h.turn;
            const mind = minds[team(seat)];
            if (seat !== 0 && mind.wantsCall(match, seat)) {
                match.call(seat);
                calls++;
                mind.called[seat] = true;
                while (h.pending) {
                    const other = 1 - h.pending.team;
                    const says = minds[other].answer(match, other + 1 === 1 ? 2 : other);
                    if (says === 'aumenta') match.call(other === 0 ? 2 : 1);
                    else {
                        ran += says === 'corre';
                        match.respond(says === 'aceita');
                    }
                }
                continue;
            }
            const card = mind.chooseCard(match, seat);
            assert.ok(h.cards[seat].includes(card));
            match.play(seat, card);
        }
        assert.ok(match.score.every((s) => s >= 0 && s <= GOAL));
    }
    return { winner: match.winner, calls, ran };
}
const N = Number(process.env.JOGOS || 60);
let wins = 0;
let calls = 0;
let ran = 0;
const t = performance.now();
for (let i = 0; i < N; i++) {
    const r = game(i + 1, i % 2 ? ['dificil', 'facil'] : ['facil', 'dificil']);
    wins += r.winner === (i % 2 ? 0 : 1);
    calls += r.calls;
    ran += r.ran;
}
console.log(`truco: ${N} partidas em ${Math.round(performance.now() - t)} ms, difícil vence ${(wins / N * 100).toFixed(0)}% do fácil, ${(calls / N).toFixed(1)} pedidos e ${(ran / N).toFixed(1)} corridas por partida`);
assert.ok(wins / N > .5, 'o nível difícil precisa ser mais forte');
assert.ok(calls / N > 1 && ran > 0);
