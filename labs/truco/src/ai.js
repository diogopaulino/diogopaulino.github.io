/**
 * Cabeça dos três jogadores da máquina.
 *
 * Ninguém espia: cada um só conhece a própria mão, a vira, o que já caiu na mesa e os sinais que
 * viu. A chance de ganhar a mão sai de Monte Carlo: sorteia-se o resto do baralho nas mãos
 * escondidas, respeitando os sinais, e joga-se a mão até o fim com uma política simples.
 *
 * ACEITAR   com chance p, aceitar vale (2p − 1)·novo e correr vale −atual. Aceita se
 *   p > (novo − atual) / (2·novo): 1/3 no truco, 1/4 no seis, 1/6 no nove.
 *   Antes, p desce um pouco, porque quem pede costuma ter jogo, e sobe se o rival já foi pego
 *   blefando (`trust`).
 * PEDIR     quando p passa do limite de cada um (`call`), ou no blefe (`bluff`) com mão fraca.
 */

import { DECK, NEXT, SUITS, after, handWinner, power, team, trickWinner } from './engine.js?v=1';

/** O jeito de cada um. `tell`: chance de o rosto entregar o blefe antes do pedido. */
export const STYLE = {
    1: { call: .70, bluff: .16, brave: .06, tell: .72, face: 'ri', signal: .75 },
    2: { call: .76, bluff: .04, brave: 0, tell: 0, face: null, signal: 1 },
    3: { call: .78, bluff: .06, brave: -.05, tell: .6, face: 'aflito', signal: .85 }
};
export const LEVEL = {
    facil: { sims: 28, noise: .34, bluff: .6, catch: .25, watch: .22 },
    medio: { sims: 110, noise: .05, bluff: 1, catch: .7, watch: .36 },
    dificil: { sims: 180, noise: 0, bluff: .9, catch: 1, watch: .5 }
};

/** Política das simulações: ganha com a menor que serve, descarta a menor se não dá. */
function quick(cards, trick, manilha, seat) {
    const sorted = [...cards].sort((a, b) => power(a, manilha) - power(b, manilha));
    if (!trick.length) return sorted.at(-1);
    const best = Math.max(...trick.map((p) => power(p.card, manilha)));
    const mine = trick.some((p) => team(p.seat) === team(seat) && power(p.card, manilha) === best)
        && !trick.some((p) => team(p.seat) !== team(seat) && power(p.card, manilha) === best);
    if (mine && (trick.length === 3 || best >= 9)) return sorted[0];
    return sorted.find((c) => power(c, manilha) > best) || sorted.find((c) => power(c, manilha) === best) || sorted[0];
}

/** Sorteia as mãos escondidas. `hints[seat]` é a carta que um sinal anunciou, com a confiança nela. */
function imagine(hand, seat, hints, random) {
    const seen = new Set([hand.vira, ...hand.cards[seat], ...hand.tricks.flat().map((p) => p.card), ...hand.trick.map((p) => p.card)]);
    const pool = DECK.filter((c) => !seen.has(c));
    const cards = [[], [], [], []];
    cards[seat] = [...hand.cards[seat]];
    for (const other of [0, 1, 2, 3]) {
        const hint = hints[other];
        if (other === seat || !hint || !hand.cards[other].length || random() > hint.trust) continue;
        const i = pool.indexOf(hint.card);
        if (i >= 0) cards[other].push(...pool.splice(i, 1));
    }
    for (const other of [0, 1, 2, 3]) {
        if (other === seat) continue;
        while (cards[other].length < hand.cards[other].length) cards[other].push(...pool.splice(Math.floor(random() * pool.length), 1));
    }
    return cards;
}

function playout(hand, cards, seat, first) {
    const trick = [...hand.trick];
    const results = [...hand.results];
    let { lead, turn } = hand;
    for (;;) {
        while (trick.length < 4) {
            const card = turn === seat && first ? first : quick(cards[turn], trick, hand.manilha, turn);
            if (turn === seat) first = null;
            cards[turn].splice(cards[turn].indexOf(card), 1);
            trick.push({ seat: turn, card });
            turn = after(turn);
        }
        const won = trickWinner(trick, hand.manilha);
        results.push(won.team);
        const winner = handWinner(results);
        if (winner !== undefined) return winner === 'empate' ? .5 : winner === team(seat) ? 1 : 0;
        lead = turn = won.seat ?? lead;
        trick.length = 0;
    }
}

/** Chance de a dupla de `seat` ganhar a mão jogando `card` agora (ou no ritmo da política). */
export function chance(hand, seat, { sims = 110, hints = {}, card = null, random = Math.random } = {}) {
    let sum = 0;
    for (let i = 0; i < sims; i++) sum += playout(hand, imagine(hand, seat, hints, random), seat, card);
    return sum / sims;
}

export class Mind {
    constructor(level = 'medio', random = Math.random) {
        this.level = LEVEL[level];
        this.random = random;
        /** Pedidos do jogador mostrados na mesa: blefes ÷ total, com prior de 1 em 4. */
        this.read = { calls: 3, bluffs: .75 };
        this.reset();
    }

    /** `seen[observador][quem]` guarda o sinal que cada um viu nesta mão. */
    reset() {
        this.seen = [{}, {}, {}, {}];
        this.called = {};
    }

    /** `seat` sinalizou `card`. Só entra na conta de quem viu. */
    notice(observer, seat, card, trust) {
        this.seen[observer][seat] = { card, trust };
    }

    options(seat) {
        return { sims: this.level.sims, hints: this.seen[seat], random: this.random };
    }

    estimate(match, seat) {
        const p = chance(match.hand, seat, this.options(seat));
        return Math.max(0, Math.min(1, p + (this.random() - .5) * 2 * this.level.noise));
    }

    chooseCard(match, seat) {
        const hand = match.hand;
        const cards = hand.cards[seat];
        if (hand.kind === 'ferro') return cards[Math.floor(this.random() * cards.length)];
        const rated = cards.map((card) => ({ card, p: chance(hand, seat, { ...this.options(seat), card }) + (this.random() - .5) * this.level.noise }));
        const best = Math.max(...rated.map((r) => r.p));
        // Quase empatadas: guarda a mais forte.
        return rated.filter((r) => r.p >= best - .025).sort((a, b) => power(a.card, hand.manilha) - power(b.card, hand.manilha))[0].card;
    }

    /** Vai pedir aumento na vez? Devolve { bluff } ou null. */
    wantsCall(match, seat) {
        if (!match.canCall(seat) || this.called[seat]) return null;
        const hand = match.hand;
        const style = STYLE[seat];
        const p = this.estimate(match, seat);
        const late = hand.results.length ? .04 : 0;
        const need = style.call - late + (hand.value > 1 ? .08 : 0);
        if (p > need && this.random() < .85) return { bluff: false, p };
        // Blefe: só no truco simples, com mão ruim e sem risco de entregar o jogo.
        const other = match.score[1 - team(seat)];
        if (hand.value === 1 && p < .34 && other + 3 < 12 && this.random() < style.bluff * this.level.bluff * .5) return { bluff: true, p };
        return null;
    }

    /** Resposta da dupla de `seat` a um pedido: 'aceita', 'corre' ou 'aumenta'. */
    answer(match, seat) {
        const { hand } = match;
        const { to, seat: caller } = hand.pending;
        const mate = (seat + 2) % 4;
        const p = (this.estimate(match, seat) + this.estimate(match, mate)) / 2;
        const bluffy = caller === 0 ? this.read.bluffs / this.read.calls : STYLE[caller].bluff;
        const fair = p - .13 + bluffy * .32 + STYLE[seat].brave;
        const mine = match.score[team(seat)];
        const theirs = match.score[1 - team(seat)];
        // Correr que já entrega o jogo não é opção.
        if (theirs + hand.value >= 12) return NEXT[to] && fair > .7 && mine + to < 12 ? 'aumenta' : 'aceita';
        if (NEXT[to] && mine + to < 12 && fair > .74 + (to > 3 ? .06 : 0)) return 'aumenta';
        const stake = Math.min(to, 12 - Math.min(mine, theirs));
        return fair > (stake - hand.value) / (2 * stake) ? 'aceita' : 'corre';
    }

    /** Mão de onze da dupla da máquina: as duas mãos contam. */
    playEleven(match, seat) {
        const mate = (seat + 2) % 4;
        const own = match.hand.cards[mate].map((c) => power(c, match.hand.manilha));
        const p = (this.estimate(match, seat) + this.estimate(match, mate)) / 2 + (Math.max(...own) >= 100 ? .1 : 0);
        return p > (match.score[1 - team(seat)] >= 9 ? .5 : .4);
    }

    /** Sinal que `seat` quer fazer: a melhor manilha que tem, ou nada. */
    signalOf(match, seat) {
        const best = match.hand.cards[seat].filter((c) => c[0] === match.hand.manilha).sort((a, b) => SUITS.indexOf(b[1]) - SUITS.indexOf(a[1]))[0];
        return best && this.random() < STYLE[seat].signal ? best : null;
    }

    /** O truco do jogador foi até o fim e as cartas apareceram. */
    learn(bluffed) {
        this.read.calls++;
        if (bluffed) this.read.bluffs++;
    }
}
