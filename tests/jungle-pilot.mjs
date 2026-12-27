// Piloto do Jungle Run. Procura, tela por tela, a sequência de comandos mais
// rápida em cópias da própria simulação, sem atalhos de regra.
import { Game, LEFT, RIGHT, UP, DOWN, JUMP, GROUND } from '../labs/jungle-run/src/game.js?v=1';

// Cópia com campos fixos: Object.assign deixaria cada clone em modo dicionário.
let clone;
function copy(game) {
    if (!clone) {
        const fields = Object.keys(game).map(key => `this.${key} = g.${key};`).join('');
        clone = new Function('Game', `const Twin = function (g) { ${fields} this.events = { push() {} }; this.visited = []; };
            Twin.prototype = Game.prototype; return Twin;`)(Game);
    }
    return new clone(game);
}

/* goal: 'right' | 'left' (sair da tela), 'down' | 'up' (trocar de andar).
   Devolve os comandos de cada passo ou null se não houver caminho. */
export function plan(game, goal, { limit = 200000, take = true, pointCost = 2 } = {}) {
    const start = copy(game);
    const room = start.room;
    const want = goal === 'right' ? 1 : goal === 'left' ? -1 : 0;
    const wantTreasure = take && start.treasureHere;
    const lives = start.lives;
    const buckets = [];
    const seen = new Set();
    let size = 0;
    let cost = 0;
    const push = (g, from, input, steps) => {
        const away = g.room !== room ? 0 : want ? (320 + want * 288 - g.x) * want : Math.max(0, Math.abs(g.x - 320) - 16);
        const total = (g.clock - start.clock) + Math.max(0, start.score - g.score) * pointCost + Math.max(0, away >> 1);
        (buckets[Math.max(cost, total)] ??= []).push({ g, from, input, steps });
        size++;
    };
    const done = g => {
        if (wantTreasure && g.count === start.count) return false;
        if (goal === 'down') return g.tunnel && g.pose === 'ground';
        if (goal === 'up') return !g.tunnel && g.pose === 'ground';
        return g.room !== room && (g.x < 320 ? 1 : -1) === want;
    };
    const run = (g, input, steps) => {
        let n = 0;
        for (; n < steps && g.state === 'playing'; n++) {
            g.step(input);
            if (g.pose === 'dead' || g.room !== room) { n++; break; }
        }
        return n;
    };
    push(start, null, 0, 0);
    for (let expanded = 0; cost < buckets.length && size; cost++) {
        for (const node of buckets[cost] ?? []) {
            size--;
            const { g } = node;
            if (g.pose === 'dead' || g.lives !== lives) continue;
            if (done(g) || g.state === 'over') {
                const inputs = [];
                for (let n = node; n.from; n = n.from) for (let i = 0; i < n.steps; i++) inputs.push(n.input);
                return inputs.reverse();
            }
            if (g.room !== room) continue;
            const key = [Math.round(g.x), Math.round(g.y), g.clock >> 1, g.pose, g.count, g.dir, g.buffer].join();
            if (seen.has(key)) continue;
            seen.add(key);
            if (++expanded > limit) return null;
            const moves = [];
            if (g.pose === 'ground') {
                const press = g.held & JUMP ? [] : [[JUMP | LEFT, 4], [JUMP | RIGHT, 4], [JUMP, 4]];
                moves.push([RIGHT, 4], [LEFT, 4], [0, 4], ...press);
                if (g.room.ladder) moves.push([goal === 'up' ? UP : DOWN, 4]);
            } else if (g.pose === 'ladder') {
                moves.push([goal === 'up' ? UP : DOWN, 6]);
                if (g.y <= GROUND + 16) moves.push([LEFT, 1], [RIGHT, 1]);
            } else if (g.pose === 'vine') {
                moves.push([0, 4]);
                if (g.clock % 4 === 0) moves.push([DOWN | (want > 0 ? RIGHT : LEFT), 1]);
            } else moves.push([g.dir > 0 ? RIGHT : g.dir < 0 ? LEFT : 0, 1]);
            for (const [input, steps] of moves) {
                const twin = copy(g);
                const ran = run(twin, input, steps);
                // No ar e no tombo não há decisão a tomar: siga até o próximo apoio.
                let tail = 0;
                const hold = twin.dir > 0 ? RIGHT : twin.dir < 0 ? LEFT : 0;
                const before = copy(twin);
                while (['air', 'hurt'].includes(twin.pose) && twin.room === room && twin.state === 'playing') {
                    twin.step(hold);
                    tail++;
                }
                if (!tail) push(twin, node, input, ran);
                else push(twin, { g: before, from: node, input, steps: ran }, hold, tail);
            }
        }
        buckets[cost] = undefined;
    }
    return null;
}
