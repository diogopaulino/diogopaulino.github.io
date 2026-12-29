/**
 * moods — o estado de espírito a bordo, da partida ao fim, e o gesto de quem está parado.
 *
 * Cada etapa tem pesos por gesto; entre duas etapas os pesos se misturam, então o convés muda de humor aos poucos, como nos depoimentos:
 *  - viagem: passeio, conversa, gente no parapeito;
 *  - 23:40 a 00:05: curiosidade, quase ninguém entende o tranco;
 *  - 00:10 a 00:45: incredulidade, coletes, espera no frio;
 *  - 00:45 a 01:20: botes descem com lugares vazios, os primeiros abraços de despedida;
 *  - 01:20 a 02:00: a proa mergulha, inquietação, gritos, reza;
 *  - 02:00 em diante: poucos botes, corrida para a ré e desespero. Com o convés inclinado, quem manda é falls.js.
 * Quem fala e quem ouve se alternam em cada roda. O sorteio é fixo por pessoa e por turno: não depende da taxa de quadros.
 */
import { at, T_HIT } from './history.js?v=8';

const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
//             viagem   noite fria       choque       00:12          00:45          01:20          01:50          02:08
const KEYS = [at(14, 17), at(14, 20), T_HIT + 60, at(15, 0, 12), at(15, 0, 45), at(15, 1, 20), at(15, 1, 50), at(15, 2, 8)];
const ALONE = {
    idle: [3, 2, 2, 2, 1, .5, .2, 0], rest: [2, 1, 1, .8, .4, 0, 0, 0], wait: [1, 1.5, 1.2, 2.6, 2.2, 1, .3, 0], lookout: [4, 3, 6, 3, 3, 2, 1, .4],
    huddle: [0, 1.6, .5, 1.2, 2, 2.4, 1.6, .8], belt: [0, 0, 0, 2.8, 1.5, .4, 0, 0], worry: [0, 0, .2, .7, 1.8, 3.6, 3.6, 1.4],
    shout: [0, 0, 0, 0, .1, .6, 1.4, 2], despair: [0, 0, 0, 0, .1, .7, 2, 2.6], pray: [0, 0, 0, 0, .05, .4, 1.1, 1.6], panic: [0, 0, 0, 0, 0, .3, 1.2, 3.2]
};
const SAY = { talk: [3, 2, 2, 2, 1.4, .6, .2, 0], tell: [2, 2, 3, 3, 3, 2.6, 1.6, .6], worry: [0, 0, 0, 0, .3, 1, 1.4, 1], shout: [0, 0, 0, 0, .1, .7, 1.6, 2.4] };
const HEAR = { listen: [4, 3, 4, 3, 2.6, 1.6, .7, .1], idle: [1, 1, .6, .5, .3, 0, 0, 0], rest: [1, .5, .4, .3, .1, 0, 0, 0], wait: [.4, .8, .6, 1.4, 1, .5, .1, 0], belt: [0, 0, 0, 1.7, .9, .2, 0, 0], huddle: [0, .8, .2, .5, 1, 1.2, .9, .5], worry: [0, 0, 0, .3, 1.2, 2.8, 3, 1.6], despair: [0, 0, 0, 0, 0, .5, 1.6, 2.4] };
/** Parte dos casais abraçados. */
const CLOSE = [.03, .05, .04, .08, .28, .5, .7, .8];
const CHILD = { rest: 'idle', shout: 'worry', despair: 'huddle', belt: 'wait', tell: 'talk', pray: 'huddle' };

let i0 = 0; let mix = 0; let last = NaN;
function stage(T) {
    if (T === last) return;
    last = T; let i = 0; while (i < KEYS.length - 2 && T >= KEYS[i + 1]) i++;
    i0 = i; mix = clamp((T - KEYS[i]) / (KEYS[i + 1] - KEYS[i]));
}
const at0 = (l) => l[i0] + (l[i0 + 1] - l[i0]) * mix;

/** Gesto de alguém parado. u = sorteio do turno (0 a 1); part = '' sozinho, 'say' falando, 'hear' ouvindo. */
export function gesture(T, u, part = '', kind = 'm') {
    stage(T);
    const l = part === 'say' ? SAY : part === 'hear' ? HEAR : ALONE;
    let sum = 0; for (const k in l) sum += at0(l[k]);
    let g = 'idle'; u *= sum; for (const k in l) { const w = at0(l[k]); if (w <= 0) continue; g = k; u -= w; if (u < 0) break; }
    return kind === 'c' ? CHILD[g] ?? g : g;
}
export function closeness(T) { stage(T); return at0(CLOSE); }
/** De 0 (passeio) a 1 (fim): encurta o turno de cada gesto e apressa o passo. */
export function fear(T) { return clamp((T - KEYS[4]) / (KEYS[7] - KEYS[4])); }
