/**
 * Campeonato: oito times, todos contra todos em sete rodadas. Vitória 3, empate 1.
 * Desempate: pontos, vitórias, saldo, gols pró e, por fim, ordem alfabética.
 *
 * Os jogos que ninguém joga saem de uma Poisson com média 1,5 · 1,22^(força própria − força do rival).
 * O sorteio é semeado, então a rodada dá o mesmo resultado se a página for recarregada no meio dela.
 */
import { rng } from './ai.js?v=1';
import { TEAMS } from './teams.js?v=1';

export const ROUNDS = 7;

/** Tabela pelo método do círculo: cada rodada tem quatro jogos e ninguém repete. */
export function schedule(ids) {
    const n = ids.length, ring = ids.slice(1), out = [];
    for (let r = 0; r < n - 1; r++) {
        const list = [ids[0], ...ring], games = [];
        for (let i = 0; i < n / 2; i++) games.push((r + i) % 2 ? [list[n - 1 - i], list[i]] : [list[i], list[n - 1 - i]]);
        out.push(games);
        ring.unshift(ring.pop());
    }
    return out;
}

export function newCup(me, seed = Date.now() % 1e9) {
    const others = TEAMS.map(t => t.id).filter(id => id !== me), random = rng(seed);
    // com time próprio na disputa, o de menor força fica de fora
    if (me === 'meu') others.splice(others.indexOf('soneca'), 1);
    for (let i = others.length - 1; i > 0; i--) {
        const j = Math.floor(random() * (i + 1));
        [others[i], others[j]] = [others[j], others[i]];
    }
    return { me, seed, round: 0, games: schedule([me, ...others]).map(r => r.map(([a, b]) => [a, b, null, null])) };
}

/** Um campeonato salvo só vale se estiver inteiro. */
export function validCup(c) {
    return Boolean(c && typeof c.me === 'string' && Number.isInteger(c.round) && c.round >= 0 && c.round <= ROUNDS
        && Array.isArray(c.games) && c.games.length === ROUNDS
        && c.games.every(r => Array.isArray(r) && r.length === 4 && r.every(g => Array.isArray(g) && g.length === 4)));
}

export const myGame = cup => cup.games[cup.round]?.find(g => g[0] === cup.me || g[1] === cup.me) ?? null;
export const rival = cup => { const g = myGame(cup); return g && (g[0] === cup.me ? g[1] : g[0]); };
export const forceOf = id => TEAMS.find(t => t.id === id)?.force ?? 3;
export const levelFor = force => (force >= 5 ? 'dificil' : force >= 3 ? 'medio' : 'facil');

function poisson(mean, random) {
    const limit = Math.exp(-mean);
    let k = 0, p = random();
    while (p > limit && k < 7) { k++; p *= random(); }
    return k;
}

/** Fecha a rodada: grava o placar de quem jogou e sorteia os outros três. */
export function closeRound(cup, mine, theirs) {
    const random = rng(cup.seed + cup.round * 7919);
    for (const g of cup.games[cup.round]) {
        if (g[0] === cup.me) [g[2], g[3]] = [mine, theirs];
        else if (g[1] === cup.me) [g[2], g[3]] = [theirs, mine];
        else {
            const d = forceOf(g[0]) - forceOf(g[1]);
            g[2] = poisson(1.5 * 1.22 ** d, random);
            g[3] = poisson(1.5 * 1.22 ** -d, random);
        }
    }
    cup.round++;
    return cup;
}

export function table(cup) {
    const rows = new Map();
    const row = id => rows.get(id) ?? rows.set(id, { id, p: 0, j: 0, v: 0, e: 0, d: 0, gp: 0, gc: 0 }).get(id);
    for (const r of cup.games) for (const [a, b, x, y] of r) {
        const A = row(a), B = row(b);
        if (x === null) continue;
        for (const [t, f, c] of [[A, x, y], [B, y, x]]) {
            t.j++;
            t.gp += f;
            t.gc += c;
            if (f > c) { t.v++; t.p += 3; } else if (f === c) { t.e++; t.p++; } else t.d++;
        }
    }
    return [...rows.values()].sort((a, b) => b.p - a.p || b.v - a.v || (b.gp - b.gc) - (a.gp - a.gc) || b.gp - a.gp || a.id.localeCompare(b.id));
}
