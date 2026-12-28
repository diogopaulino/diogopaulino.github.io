/**
 * Regras do truco paulista, sem tela.
 *
 * LUGARES   0 você, 1 à direita (Tonho), 2 parceira (Jussara), 3 à esquerda (Osmar). O jogo gira
 *   no sentido anti-horário: 0 → 1 → 2 → 3. Dupla = lugar % 2.
 * CARTAS    40 (sem 8, 9 e 10). Força: 4 < 5 < 6 < 7 < Q < J < K < A < 2 < 3.
 *   Vira-se uma carta; as quatro do valor seguinte são as manilhas e vencem todas as outras:
 *   ouros < espadas (espadilha) < copas < paus (zap).
 * MÃO       melhor de três vazas. Empate na 1ª: quem fizer a 2ª leva. Empate na 2ª ou na 3ª:
 *   vale a 1ª. Três empates: ninguém pontua. Quem faz a vaza sai na próxima; no empate, sai de
 *   novo quem tinha saído.
 * APOSTA    a mão vale 1 → 3 (truco) → 6 → 9 → 12, alternando as duplas. Quem corre entrega o
 *   valor anterior ao pedido.
 * ONZE      dupla com 11 olha as cartas do parceiro e escolhe: jogar valendo 3 ou correr e dar 1.
 *   Ninguém pode trucar. 11 a 11 é mão de ferro: todos jogam sem ver as cartas.
 * Jogo até 12.
 */

export const RANKS = ['4', '5', '6', '7', 'Q', 'J', 'K', 'A', '2', '3'];
export const SUITS = ['o', 'e', 'c', 'p'];
export const SUIT_NAME = { o: 'ouros', e: 'espadas', c: 'copas', p: 'paus' };
export const MANILHA_NAME = { o: 'ouros', e: 'espadilha', c: 'copas', p: 'zap' };
export const NEXT = { 1: 3, 3: 6, 6: 9, 9: 12 };
export const CALL_NAME = { 3: 'Truco', 6: 'Seis', 9: 'Nove', 12: 'Doze' };
export const GOAL = 12;

export const DECK = RANKS.flatMap((r) => SUITS.map((s) => r + s));
export const team = (seat) => seat % 2;
export const after = (seat) => (seat + 1) % 4;
export const manilhaOf = (vira) => RANKS[(RANKS.indexOf(vira[0]) + 1) % RANKS.length];

/** Força de comparação: manilha 100 a 103, resto 0 a 9. */
export function power(card, manilha) {
    return card[0] === manilha ? 100 + SUITS.indexOf(card[1]) : RANKS.indexOf(card[0]);
}

export function cardName(card, manilha) {
    const rank = { Q: 'Dama', J: 'Valete', K: 'Rei', A: 'Ás' }[card[0]] || card[0];
    const name = `${rank} de ${SUIT_NAME[card[1]]}`;
    return card[0] === manilha ? `${name}, ${card[1] === 'p' ? 'o zap' : `manilha de ${SUIT_NAME[card[1]]}`}` : name;
}

/** Resultado de uma vaza completa: { team, seat } ou { team: null } no empate entre duplas. */
export function trickWinner(plays, manilha) {
    const best = Math.max(...plays.map((p) => power(p.card, manilha)));
    const top = plays.filter((p) => power(p.card, manilha) === best);
    return new Set(top.map((p) => team(p.seat))).size > 1 ? { team: null, seat: null } : { team: team(top[0].seat), seat: top[0].seat };
}

/** Dupla que levou a mão, 'empate' em três empates ou undefined se ainda há jogo. */
export function handWinner(results) {
    const [a, b, c] = results;
    if (results.length < 2) return undefined;
    if (a === null && b !== null) return b;
    if (a !== null && (b === null || b === a)) return a;
    if (results.length < 3) return undefined;
    if (c !== null) return c;
    return a === null ? 'empate' : a;
}

export function shuffle(random = Math.random) {
    const deck = [...DECK];
    for (let i = deck.length - 1; i > 0; i--) {
        const j = Math.floor(random() * (i + 1));
        [deck[i], deck[j]] = [deck[j], deck[i]];
    }
    return deck;
}

export class Match {
    constructor({ random = Math.random, score = [0, 0], dealer = 3 } = {}) {
        this.random = random;
        this.score = [...score];
        this.dealer = dealer;
        this.hand = null;
        this.count = 0;
    }

    get winner() {
        return this.score[0] >= GOAL ? 0 : this.score[1] >= GOAL ? 1 : null;
    }

    deal(deck = shuffle(this.random)) {
        if (this.count) this.dealer = after(this.dealer);
        this.count++;
        const lead = after(this.dealer);
        const cards = [[], [], [], []];
        let i = 0;
        for (let round = 0; round < 3; round++) for (let k = 0; k < 4; k++) cards[(lead + k) % 4].push(deck[i++]);
        const vira = deck[i];
        const eleven = this.score.map((s) => s === GOAL - 1);
        const kind = eleven[0] && eleven[1] ? 'ferro' : eleven[0] || eleven[1] ? 'onze' : 'normal';
        this.hand = {
            cards, vira, manilha: manilhaOf(vira), kind,
            value: 1, raiser: null, pending: null,
            deciding: kind === 'onze' ? (eleven[0] ? 0 : 1) : null,
            trick: [], tricks: [], results: [], lead, turn: lead, over: null
        };
        return this.hand;
    }

    /** Mão de onze: jogar (vale 3) ou correr (1 ponto para a outra dupla). */
    decide(play) {
        const h = this.hand;
        if (h.deciding === null) throw new Error('Não é mão de onze');
        const who = h.deciding;
        h.deciding = null;
        if (play) h.value = 3;
        else this.finish(1 - who, 1, 'correu');
    }

    canCall(seat) {
        const h = this.hand;
        const t = team(seat);
        if (!h || h.over || h.kind !== 'normal' || h.deciding !== null) return false;
        const base = h.pending ? h.pending.to : h.value;
        if (h.pending ? h.pending.team === t : h.turn !== seat || h.raiser === t) return false;
        // Não se aumenta além do que já fecha o jogo.
        return Boolean(NEXT[base]) && this.score[t] + base < GOAL;
    }

    /** Pede truco, seis, nove ou doze. Com pedido aberto do outro lado, aceita e aumenta. */
    call(seat) {
        if (!this.canCall(seat)) throw new Error('Pedido fora de hora');
        const h = this.hand;
        if (h.pending) {
            h.value = h.pending.to;
            h.raiser = h.pending.team;
        }
        h.pending = { team: team(seat), seat, to: NEXT[h.value] };
        return h.pending;
    }

    respond(accept) {
        const h = this.hand;
        if (!h.pending) throw new Error('Não há pedido');
        const { team: caller, to } = h.pending;
        h.pending = null;
        if (accept) {
            h.value = to;
            h.raiser = caller;
        } else this.finish(caller, h.value, 'correu');
    }

    canPlay(seat) {
        const h = this.hand;
        return Boolean(h && !h.over && h.turn === seat && !h.pending && h.deciding === null && h.trick.length < 4);
    }

    play(seat, card) {
        const h = this.hand;
        if (!this.canPlay(seat)) throw new Error('Carta fora da vez');
        const i = h.cards[seat].indexOf(card);
        if (i < 0) throw new Error('Carta que não está na mão');
        h.cards[seat].splice(i, 1);
        h.trick.push({ seat, card });
        h.turn = after(seat);
        if (h.trick.length < 4) return null;
        const won = trickWinner(h.trick, h.manilha);
        h.tricks.push(h.trick);
        h.results.push(won.team);
        h.lead = won.seat ?? h.lead;
        h.turn = h.lead;
        h.trick = [];
        const winner = handWinner(h.results);
        if (winner !== undefined) this.finish(winner === 'empate' ? null : winner, h.value, winner === 'empate' ? 'empate' : 'vazas');
        return won;
    }

    finish(winner, points, how) {
        if (winner !== null) this.score[winner] = Math.min(GOAL, this.score[winner] + points);
        this.hand.over = { winner, points: winner === null ? 0 : points, how };
    }
}
