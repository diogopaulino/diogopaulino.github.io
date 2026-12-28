/**
 * Adversário. Ele joga com as mesmas regras e a mesma física de quem está do outro lado: imagina
 * lances, roda cada um em `physics.js` numa cópia da mesa e fica com o melhor.
 *
 *   1. Sorteia candidatos (botão × direção da bola × força × rasteira ou cavada).
 *   2. Roda todos sem erro e dá nota ao resultado com `value`.
 *   3. Repete os melhores com o tremor de mão do nível; vale a média. Lance bom mas arriscado perde.
 *
 *   nota = 0,45·avanço + 1,1·chance de chute na próxima + apoio de um botão atrás da bola
 *          − perigo (a mesma conta para o adversário) quando a posse se perde
 *
 * `think` é um gerador: devolve o controle a cada poucos lances. No worker ele roda direto;
 * sem worker, a tela avança o cálculo aos pedaços e não trava.
 */
import {
    BALL, BUTTON, DECEL, FIELD, GOAL, KEEPER, SMALL, VMAX,
    aim, atRest, clearPath, cloneWorld, contactSpeed, copyWorld, flick, reach, step, throwBall
} from './physics.js?v=1';
import { clampKeeper, inArea } from './match.js?v=1';

/** hand: tremor da mão em graus na direção do botão · force: erro relativo de força · eye: chance de enxergar cada chute */
export const LEVELS = {
    facil: { tries: 70, deep: 5, runs: 2, hand: 0.7, force: 0.15, eye: 0.6, brave: 0.10, keeper: { out: 24, err: 16 } },
    medio: { tries: 130, deep: 8, runs: 4, hand: 0.5, force: 0.1, eye: 0.85, brave: 0.14, keeper: { out: 52, err: 7 } },
    dificil: { tries: 210, deep: 12, runs: 6, hand: 0.2, force: 0.05, eye: 1, brave: 0.18, keeper: { out: 76, err: 3 } }
};

export function rng(seed) {
    let a = seed >>> 0;
    return () => {
        a = (a + 0x6d2b79f5) | 0;
        let t = Math.imul(a ^ (a >>> 15), 1 | a);
        t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}

const gauss = random => Math.sqrt(-2 * Math.log(1 - random())) * Math.cos(2 * Math.PI * random());
const side = team => (team === 0 ? 1 : -1);

/**
 * Tremor da mão: o erro nasce na palheta, então cresce com o caminho até a bola.
 *   ângulo do botão ± hand·(0,5 + 0,5·força)°, e na bola isso vira ≈ erro·L / 28
 */
export function shake(vx, vy, { hand, force }, random) {
    const s = Math.hypot(vx, vy), a = gauss(random) * hand * (0.5 + 0.5 * s / VMAX) * Math.PI / 180;
    const k = 1 + gauss(random) * force * 0.5, c = Math.cos(a) * k, n = Math.sin(a) * k;
    return [vx * c - vy * n, vx * n + vy * c];
}

/**
 * Onde pôr o goleiro: na bissetriz do ângulo que a bola vê entre as traves, `out` mm à frente da
 * linha e virado para a bola. Quanto mais perto da bola, mais ângulo fecha e mais fácil é encobrir.
 */
export function keeperSpot(w, team, { out = 40, err = 0 } = {}, random = () => 0.5, onLine = false) {
    const { b } = w, s = side(team), gx = -s * FIELD.x;
    const toPost = y => Math.atan2(y - b.y, (gx - b.x) * -s);
    const mid = (toPost(GOAL.half) + toPost(-GOAL.half)) / 2;
    const deep = onLine ? KEEPER.hx : Math.min(out, Math.max(14, Math.abs(gx - b.x) * 0.45));
    const x = gx + s * deep, run = Math.max(0, (x - b.x) * -s);
    const y = b.y + Math.tan(mid) * run + gauss(random) * err;
    const face = onLine ? 0 : Math.max(-0.5, Math.min(0.5, -s * mid * 0.8));
    return clampKeeper(w, team, x, y, face, onLine);
}

function blockers(w, ax, ay, bx, by, wide, skip) {
    const ex = bx - ax, ey = by - ay, L = Math.hypot(ex, ey) || 1, ux = ex / L, uy = ey / L;
    for (const o of w.d) {
        if (o.id === skip) continue;
        const rx = o.x - ax, ry = o.y - ay, t = rx * ux + ry * uy;
        if (t > 4 && t < L && Math.abs(rx * uy - ry * ux) < wide) return true;
    }
    return false;
}

/** Quanto a bola vê do gol, de 0 a 1: ângulo livre entre as traves, descontados os botões na linha. */
export function sight(w, team) {
    const { b } = w, gx = side(team) * FIELD.x, run = Math.abs(gx - b.x);
    if (b.x * side(team) <= 0) return 0;
    let open = 0;
    for (const y of [-46, -23, 0, 23, 46]) if (!blockers(w, b.x, b.y, gx, y, BUTTON.r + BALL.r, -1)) open++;
    const angle = Math.atan2(GOAL.half - b.y, run) + Math.atan2(GOAL.half + b.y, run);
    return Math.min(1, angle / 0.5) * open / 5;
}

/** Melhor botão de `team` para empurrar a bola na direção do gol: 0 (ninguém) a 1 (colado e livre). */
export function support(w, team, spent = -1) {
    const { b } = w, dx = side(team) * FIELD.x - b.x, dy = -b.y, l = Math.hypot(dx, dy) || 1, g = reach(false);
    const cx = b.x - dx / l * g, cy = b.y - dy / l * g;
    let best = 0;
    for (const d of w.d) {
        if (d.team !== team || d.id === spent) continue;
        const ex = cx - d.x, ey = cy - d.y, L = Math.hypot(ex, ey), cos = L < 1 ? 1 : (ex * dx + ey * dy) / (L * l);
        if (cos < 0.25) continue;
        const q = (0.35 + 0.65 * cos) * (1 - Math.min(0.8, L / 1100));
        if (q > best && clearPath(w, d.id, cx, cy)) best = q;
    }
    return best;
}

const progress = (w, team) => (w.b.x * side(team) + FIELD.x) / (2 * FIELD.x);

function value(w, ctx) {
    const { log, b } = w, t = ctx.team, o = 1 - t;
    if (log.goal >= 0) return log.goal === t ? -3 : ctx.shot && log.foul < 0 && !log.ownBefore ? 3 : -0.5;
    if (log.foul >= 0) return inArea(log.foulX, log.foulY, t) ? -2.6 : -0.7 - 0.7 * (1 - progress(w, t));
    const danger = 0.15 + 0.5 * progress(w, o) + 0.8 * sight(w, o) * support(w, o);
    if (!log.ball || log.ownBefore) return -0.35 - danger;
    if (ctx.shot) {
        // chute sem gol: ainda conta passar perto, acertar a trave e não deixar rebote ruim
        if (log.out) return (Math.abs(log.out.y) < 130 && log.out.line === 'fundo' ? -0.05 : -0.2) + (log.post ? 0.1 : 0);
        return -0.12 - danger * 0.4;
    }
    if (log.out) {
        const mine = log.last === o && ctx.left > 1;
        if (!mine) return -0.3 - (log.out.line === 'lateral' ? danger * 0.6 : 0.1);
        return log.out.line === 'fundo' ? 0.55 : 0.2 + 0.4 * progress(w, t);
    }
    if (inArea(b.x, b.y, o, SMALL) || (log.lastKeeper === o && inArea(b.x, b.y, o))) return -0.25;
    if (inArea(b.x, b.y, t, SMALL)) return -0.1;
    const left = log.after ? Math.min(3, ctx.left - 1) : ctx.left - 1;
    if (left <= 0) return -0.4 - danger;
    const tired = ctx.solo.id === w.kicker && ctx.solo.n >= 2 ? w.kicker : -1;
    const help = support(w, t, tired), look = sight(w, t);
    const ready = ctx.opened && ctx.taken >= 1 ? 1 : 0.4;
    return 0.45 * progress(w, t) + 1.1 * look * help * ready + 0.3 * help - (help === 0 ? 0.55 : 0)
        - (left < ctx.left - 1 ? 0.18 : 0) - Math.max(0, Math.abs(b.y) - 380) / 900;
}

function simulate(sim, from, act) {
    copyWorld(sim, from);
    if (act.id < 0) throwBall(sim, act.team, act.vx, act.vy, act.vz);
    else flick(sim, act.id, act.vx, act.vy, act.chip);
    while (sim.t < 4.5) {
        step(sim);
        if (sim.t > 0.03 && (atRest(sim) || (!sim.b.live && sim.log.goal < 0))) break;
        if (sim.log.goal >= 0 || sim.log.foul >= 0) break;
    }
    return sim;
}

function options(state, level, random) {
    const { w, team, legal, restart, canShoot } = state, { b } = w, s = side(team), list = [];
    const push = (id, dx, dy, power, chip) => {
        const a = aim(w.d[id], b, dx, dy, power, chip);
        if (a && a.ok && clearPath(w, id, a.cx, a.cy)) list.push({ id, team, vx: a.vx, vy: a.vy, chip, power, dx, dy });
    };
    const near = legal.map(id => ({ id, q: Math.hypot(w.d[id].x - b.x, w.d[id].y - b.y) + (w.d[id].x * s > b.x * s ? 260 : 0) }))
        .sort((p, q) => p.q - q.q).slice(0, 5).map(o => o.id);
    const gx = s * FIELD.x, far = Math.hypot(gx - b.x, b.y);

    if (state.shot) {
        for (const id of near.slice(0, 3)) {
            for (let i = 0; i < level.tries * 0.45; i++) {
                const y = (random() * 2 - 1) * (GOAL.half - 4), l = Math.hypot(gx - b.x, y - b.y), chip = random() < 0.45;
                push(id, (gx - b.x) / l, (y - b.y) / l, chip ? 0.45 + random() * 0.45 : 0.5 + random() * 0.5, chip);
            }
        }
        return list;
    }
    if (restart === 'meta' || restart === 'goleiro') {
        for (let i = 0; i < level.tries * 0.5; i++) {
            const a = (random() - 0.5) * 2.2, v = 500 + random() * 1500, up = random() < 0.5 ? 0 : v * (0.2 + random() * 0.5);
            list.push({ id: -1, team, vx: Math.cos(a) * v * s, vy: Math.sin(a) * v, vz: up });
        }
        return list;
    }
    for (const id of near) {
        for (let i = 0; i < level.tries / near.length; i++) {
            // metade mira o gol ou um companheiro à frente; o resto explora em leque
            let a = Math.atan2(-b.y, gx - b.x) + (random() - 0.5) * 2.4;
            if (random() < 0.35) {
                const m = w.d[team * 10 + Math.floor(random() * 10)];
                if (m.id !== id) a = Math.atan2(m.y - b.y + (random() - 0.5) * 80, m.x + s * 60 - b.x);
            }
            const p = 0.12 + random() ** 1.4 * (far > 900 ? 0.6 : 0.42);
            push(id, Math.cos(a), Math.sin(a), p, random() < 0.08);
        }
    }
    return list;
}

/**
 * @param state { w, team, legal, restart, canShoot, shot, left, solo, opened, taken }
 * @returns gerador; o valor final é { announce } ou { id, vx, vy, vz, chip }
 */
export function* think(state, levelName, seed) {
    const level = LEVELS[levelName], random = rng(seed), sim = cloneWorld(state.w), from = state.w;
    const ctx = { ...state };
    const score = act => value(simulate(sim, from, act), ctx);
    const refine = function* (list, runs) {
        for (const act of list) {
            let sum = 0;
            for (let i = 0; i < runs; i++) {
                const [vx, vy] = act.id < 0 ? [act.vx, act.vy] : shake(act.vx, act.vy, level, random);
                sum += score({ ...act, vx, vy });
            }
            act.mean = sum / runs * 0.8 + act.score * 0.2;
            yield;
        }
        return list.sort((a, b) => b.mean - a.mean);
    };
    const best = function* (list) {
        for (let i = 0; i < list.length; i++) {
            list[i].score = score(list[i]);
            if (i % 4 === 3) yield;
        }
        list.sort((a, b) => b.score - a.score);
        return yield* refine(list.slice(0, level.deep), level.runs);
    };

    if (state.shot) {
        const top = (yield* best(options(ctx, level, random)))[0];
        return top ?? desperate(state);
    }

    let shoot = 0;
    if (state.canShoot && random() < level.eye) {
        // ensaia o chute com o goleiro onde ele mesmo o colocaria
        const t = 1 - state.team, k = keeperSpot(from, t, { out: 45 });
        const keep = { ...from.k[t] };
        Object.assign(from.k[t], k);
        ctx.shot = true;
        const tries = options(ctx, { ...level, tries: level.tries * 0.5 }, random);
        const top = yield* best(tries);
        shoot = top[0] ? top[0].mean : -1;
        ctx.shot = false;
        Object.assign(from.k[t], keep);
        if (top[0] && (state.left === 1 || shoot > level.brave * 3)) return { announce: true, hope: shoot };
    }
    const list = yield* best(options(ctx, level, random));
    if (state.canShoot && shoot !== 0 && (!list[0] || shoot > list[0].mean)) return { announce: true, hope: shoot };
    return list[0] ?? desperate(state);
}

/** Sem caminho limpo: empurra o botão mais próximo contra a bola e segue o jogo. */
function desperate({ w, team, legal, restart }) {
    if (!legal.length) return { id: -1, team, vx: side(team) * 1200, vy: 250, vz: 300 };
    const { b } = w;
    let pick = null;
    for (const id of legal) {
        const d = w.d[id], dx = b.x - d.x, dy = b.y - d.y, l = Math.hypot(dx, dy);
        const open = clearPath(w, id, b.x - dx / l * reach(false), b.y - dy / l * reach(false));
        const cost = l + (open ? 0 : 2000) + (dx * side(team) < 0 ? 300 : 0);
        if (!pick || cost < pick.cost) pick = { id, cost, dx: dx / l, dy: dy / l, l };
    }
    const v = Math.min(VMAX, Math.sqrt(contactSpeed(restart ? 0.4 : 0.3) ** 2 + 2 * DECEL * pick.l));
    return { id: pick.id, team, vx: pick.dx * v, vy: pick.dy * v, chip: false };
}

export function snapshot(match) {
    return {
        w: cloneWorld(match.w), team: match.turn, legal: match.legal(), restart: match.restart?.type ?? null,
        canShoot: match.canShoot(), shot: match.shot, left: match.left, solo: { ...match.solo }, opened: match.opened, taken: match.taken
    };
}

export function finish(gen) {
    let r = gen.next();
    while (!r.done) r = gen.next();
    return r.value;
}
