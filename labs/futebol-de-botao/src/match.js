/**
 * Regras da partida. Só estado e decisão: quem desenha e quem toca som leem `match` e a fila `news`.
 *
 * Base: Regra 12 Toques da CBFM, com atalhos de regra de casa para caber no celular.
 *   Posse     12 toques por posse e 3 seguidos por botão. Só muda de lado nos casos abaixo.
 *   Furada    o botão não chega à bola: bola do adversário, onde parou (art. 47).
 *   Falta     bater em adversário antes da bola: tiro livre direto; dentro da área, pênalti (85, 91).
 *   Prensa    encostar num companheiro antes da bola: posse do adversário (30).
 *   Encosto   depois da bola, tocar em adversário: restam no máximo 3 toques (29).
 *   Estouro   acabaram os toques com a bola em campo: tiro livre indireto (26).
 *   A gol     chute só vale anunciado, com a bola no campo de ataque. O goleiro é posto antes e, dê no
 *             que der, a posse muda (67 a 78). Sem anúncio, bola na rede é tiro de meta (72).
 *   Goleiro   bola parada na pequena área é do goleiro, que repõe com a mão (35).
 *   Saída     a gol só depois de a bola deixar o círculo central e a partir do 3º toque (22).
 *   Atalhos   o botão da cobrança já vem posto atrás da bola; os outros abrem 8 cm; o relógio corre
 *             direto; quem segura a bola mais de `patience` segundos perde a posse (cera).
 */
import {
    AREA, BALL, BUTTON, CIRCLE, FIELD, GOAL, KEEPER, SMALL, SPOT, TABLE,
    atRest, createWorld, flick, reach, settle, step, throwBall
} from './physics.js?v=1';

export const MAX_TOUCHES = 12;
export const PER_BUTTON = 3;

const side = team => (team === 0 ? 1 : -1);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

/** Saída: três no círculo com a posse; sem ela, dois na beira do círculo e um atrás (art. 21). */
const BACK = [[-430, -330], [-500, -115], [-500, 115], [-430, 330], [-335, 0]];
const WITH = [[-88, 0], [-58, -86], [-58, 86], [-64, -497], [-64, 497]];
const WITHOUT = [[-26, -188], [-26, 188], [-188, 0], [-64, -497], [-64, 497]];

export function formation(w, kickoff) {
    for (let team = 0; team < 2; team++) {
        const s = side(team), spots = [...(team === kickoff ? WITH : WITHOUT), ...BACK];
        spots.forEach(([x, y], i) => {
            Object.assign(w.d[team * 10 + i], { x: x * s, y: y * s, vx: 0, vy: 0, w: 0, a: team ? Math.PI : 0 });
        });
        restKeeper(w, team);
    }
    ballAt(w, 0, 0);
}

export function ballAt(w, x, y) {
    Object.assign(w.b, { x, y, z: BALL.r, vx: 0, vy: 0, vz: 0, wx: 0, wy: 0, wz: 0, live: true, on: -1 });
}

export function restKeeper(w, team) {
    const s = side(team);
    Object.assign(w.k[team], { x: -s * (FIELD.x - 24), y: 0, a: 0 });
}

/** Mantém o goleiro dentro da pequena área, sem pisar atrás da linha nem encavalar em botão. */
export function clampKeeper(w, team, x, y, a = 0, onLine = false) {
    const s = side(team), hx = Math.abs(Math.cos(a)) * KEEPER.hx + Math.abs(Math.sin(a)) * KEEPER.hy;
    const hy = Math.abs(Math.sin(a)) * KEEPER.hx + Math.abs(Math.cos(a)) * KEEPER.hy;
    const out = onLine ? hx : clamp(FIELD.x + x * s, hx + 1, SMALL.x - hx);
    return { x: -s * (FIELD.x - out), y: clamp(y, -SMALL.y + hy, SMALL.y - hy), a };
}

export function inArea(x, y, team, box = AREA) {
    return -x * side(team) > FIELD.x - box.x && Math.abs(y) < box.y;
}

export class Match {
    /** @param {{ minutes:number, patience?:number, kickoff?:number, world?:object }} o minutos de cada tempo */
    constructor({ minutes = 3, patience = 25, kickoff = 0, world = createWorld() } = {}) {
        this.w = world;
        this.minutes = minutes;
        this.patience = patience;
        this.firstKick = kickoff;
        this.score = [0, 0];
        this.half = 1;
        this.clock = minutes * 60;
        this.news = [];
        this.stats = [0, 1].map(() => ({ shots: 0, saves: 0, fouls: 0, touches: 0, corners: 0, time: 0, posts: 0 }));
        this.scorers = [];
        this.phase = 'ready';
        this.kickoff(kickoff);
    }

    say(type, data = {}) {
        this.news.push({ type, team: this.turn, ...data });
    }

    // ---------- posse e bola parada ----------

    possess(team, { keep = false } = {}) {
        if (!keep || team !== this.turn) {
            this.left = MAX_TOUCHES;
            this.solo = { id: -1, n: 0 };
        }
        this.turn = team;
        this.shot = false;
        this.wait = 0;
        this.restart = null;
        this.phase = 'ready';
    }

    kickoff(team) {
        formation(this.w, team);
        this.possess(team);
        this.restart = { type: 'saida', id: team * 10 };
        this.opened = false;
        this.taken = 0;
        this.barred = -1;
        this.say('saida');
    }

    /** Abre `gap` mm em volta da bola. Ninguém sai da mesa nem fica encavalado. */
    clearAround(x, y, gap, skip = -1) {
        for (let pass = 0; pass < 24; pass++) {
            let moved = false;
            for (const d of this.w.d) {
                if (d.id === skip) continue;
                const push = (px, py, min) => {
                    let dx = d.x - px, dy = d.y - py, l = Math.hypot(dx, dy);
                    if (l >= min) return;
                    if (l < 0.01) { dx = -px || 1; dy = -py; l = Math.hypot(dx, dy); }
                    d.x = px + dx / l * (min + 0.5);
                    d.y = py + dy / l * (min + 0.5);
                    moved = true;
                };
                push(x, y, gap + BUTTON.r);
                for (const o of this.w.d) if (o.id !== d.id) push(o.x, o.y, BUTTON.r * 2 + 1);
                const lx = TABLE.x - BUTTON.r - 5, ly = TABLE.y - BUTTON.r - 5;
                if (Math.abs(d.x) > lx) { d.x = Math.sign(d.x) * lx; d.y += d.y > 0 ? -9 : 9; moved = true; }
                if (Math.abs(d.y) > ly) { d.y = Math.sign(d.y) * ly; d.x += d.x > 0 ? -9 : 9; moved = true; }
            }
            if (!moved) return;
        }
    }

    /** Traz para trás da bola o botão mais próximo do time, na direção (dx, dy) da cobrança. */
    placeKicker(team, dx, dy, gap = 10, avoid = -1) {
        const { b, d } = this.w, l = Math.hypot(dx, dy) || 1, far = reach(false) + gap;
        const x = b.x - dx / l * far, y = b.y - dy / l * far;
        let best = null, near = Infinity;
        for (const o of d) {
            if (o.team !== team || o.id === avoid) continue;
            const q = Math.hypot(o.x - x, o.y - y);
            if (q < near) { near = q; best = o; }
        }
        best.x = clamp(x, -TABLE.x + BUTTON.r + 1, TABLE.x - BUTTON.r - 1);
        best.y = clamp(y, -TABLE.y + BUTTON.r + 1, TABLE.y - BUTTON.r - 1);
        return best.id;
    }

    setPiece(type, team, x, y, extra = {}) {
        const w = this.w;
        this.possess(team);
        ballAt(w, x, y);
        const s = side(team);
        let id = -1;
        if (type === 'lateral') id = this.placeKicker(team, s * 0.35, -Math.sign(y), 20);
        else if (type === 'escanteio') id = this.placeKicker(team, -s * 0.5, -Math.sign(y), 20);
        else if (type === 'penalti') id = this.placeKicker(team, s, 0, 60);
        else if (type === 'falta' || type === 'indireto') id = this.placeKicker(team, s * FIELD.x - x, -y, 26);
        if (type === 'penalti') this.emptyArea(1 - team, id);
        this.clearAround(x, y, 80, id);
        if (type === 'penalti') this.emptyArea(1 - team, id);
        restKeeper(w, 0);
        restKeeper(w, 1);
        this.restart = { type, id, ...extra };
        // quem cobra não finaliza em seguida; na falta direta, no escanteio e no pênalti o próprio lance já pode ser a gol
        this.barred = id;
        this.say(type, extra);
        if (type === 'penalti') this.announce();
    }

    emptyArea(team, skip) {
        const s = side(team), line = FIELD.x - AREA.x - BUTTON.r - 2;
        for (const d of this.w.d) {
            if (d.id === skip) continue;
            const deep = -d.x * s, half = Math.hypot(deep - (FIELD.x - SPOT), d.y);
            if ((deep > line && Math.abs(d.y) < AREA.y + BUTTON.r) || half < CIRCLE + BUTTON.r) {
                d.x = -s * (Math.abs(d.y) < 130 ? FIELD.x - SPOT - CIRCLE - BUTTON.r - 6 : line - 4);
            }
        }
    }

    goalKick(team, type = 'meta') {
        const s = side(team), w = this.w;
        this.possess(team, { keep: type === 'goleiro' });
        ballAt(w, -s * (FIELD.x - SMALL.x + 4), clamp(w.b.y || 0, -90, 90));
        for (const d of w.d) {
            if (inArea(d.x, d.y, team, { x: SMALL.x + BUTTON.r, y: SMALL.y + BUTTON.r })) d.x = -s * (FIELD.x - SMALL.x - BUTTON.r - 8);
        }
        this.clearAround(w.b.x, w.b.y, 80);
        Object.assign(w.k[team], { x: w.b.x - s * (BALL.r + KEEPER.hx + 1), y: w.b.y, a: 0 });
        restKeeper(w, 1 - team);
        this.restart = { type, id: -1 };
        this.barred = -1;
        this.say(type);
    }

    // ---------- lances ----------

    /** Botões que podem ser acionados agora. Vazio quando a reposição é do goleiro. */
    legal() {
        if (this.phase !== 'ready') return [];
        if (this.restart) return this.restart.id >= 0 ? [this.restart.id] : [];
        const free = this.w.d.filter(d => d.team === this.turn && this.touchesOf(d.id) && !(this.shot && d.id === this.barred)).map(d => d.id);
        // bola parada em cima de um botão só sai com ele (art. 31)
        return free.includes(this.w.b.on) ? [this.w.b.on] : free;
    }

    touchesOf(id) {
        return this.solo.id === id ? PER_BUTTON - this.solo.n : PER_BUTTON;
    }

    canShoot() {
        const type = this.restart?.type;
        if (this.phase !== 'ready' || this.w.b.x * side(this.turn) <= 0) return false;
        if (type) return type === 'falta' || type === 'penalti' || type === 'escanteio';
        return this.left > 0 && this.opened && this.taken >= 2;
    }

    /** Pede "a gol". O goleiro de quem defende precisa ser posto (`placeKeeper`) antes do chute. */
    announce() {
        if (this.shot || !this.canShoot()) return false;
        this.shot = true;
        this.wait = 0;
        this.phase = 'keeper';
        this.say('a-gol');
        return true;
    }

    placeKeeper(x, y, a = 0) {
        if (this.phase !== 'keeper') return;
        const t = 1 - this.turn;
        Object.assign(this.w.k[t], clampKeeper(this.w, t, x, y, a, this.restart?.type === 'penalti'));
    }

    keeperReady() {
        if (this.phase !== 'keeper') return;
        // o defensor que pisava na pequena área abre espaço para o goleiro
        const t = 1 - this.turn, k = this.w.k[t];
        for (const d of this.w.d) {
            if (d.id === this.restart?.id) continue;
            const l = Math.hypot(d.x - k.x, d.y - k.y);
            if (l < KEEPER.hy + BUTTON.r && inArea(d.x, d.y, t, { x: SMALL.x + BUTTON.r, y: SMALL.y + BUTTON.r })) {
                d.x = k.x + side(t) * (KEEPER.hy + BUTTON.r + 6);
            }
        }
        this.phase = 'ready';
        this.wait = 0;
        this.say('pode-chutar');
    }

    play(id, vx, vy, chip = false) {
        if (this.phase !== 'ready' || !this.legal().includes(id)) return false;
        const free = this.restart?.type;
        this.solo = this.solo.id === id ? { id, n: this.solo.n + 1 } : { id, n: 1 };
        this.count();
        this.before = { x: this.w.b.x, y: this.w.b.y, type: free, id };
        flick(this.w, id, vx, vy, chip);
        this.restart = null;
        return true;
    }

    /** Reposição do goleiro com a mão. */
    throwIn(vx, vy, vz = 0) {
        if (this.phase !== 'ready' || !this.restart || this.restart.id >= 0) return false;
        this.count();
        this.solo = { id: -1, n: 0 };
        this.before = { x: this.w.b.x, y: this.w.b.y, type: this.restart.type, id: -1 };
        throwBall(this.w, this.turn, vx, vy, vz);
        this.restart = null;
        return true;
    }

    count() {
        this.left--;
        this.taken++;
        this.stats[this.turn].touches++;
        if (this.shot) this.stats[this.turn].shots++;
        this.phase = 'moving';
    }

    /** Um passo de física. Devolve true quando o lance terminou e já foi julgado. */
    tick() {
        if (this.phase !== 'moving') return false;
        step(this.w);
        if (Math.hypot(this.w.b.x, this.w.b.y) > CIRCLE) this.opened = true;
        if (this.w.t < 0.03 || (this.w.t < 9 && !atRest(this.w))) return false;
        settle(this.w);
        this.judge();
        return true;
    }

    /** Relógio corrido. `thinking` conta a cera de quem está com a posse. */
    time(dt, thinking = true) {
        if (this.phase === 'end' || this.phase === 'half') return;
        this.clock = Math.max(0, this.clock - dt);
        this.stats[this.turn].time += dt;
        if (this.phase !== 'ready') return;
        if (thinking) this.wait += dt;
        if (this.clock === 0 && !this.shot) return this.whistle();
        if (this.wait > this.patience) {
            const t = 1 - this.turn;
            this.say('cera');
            if (this.restart?.id < 0) this.setPiece('escanteio', t, side(t) * (FIELD.x - 10), 510 * (this.w.b.y < 0 ? -1 : 1));
            else {
                this.shot = false;
                this.hand(t);
            }
        }
    }

    whistle() {
        this.shot = false;
        if (this.half === 1) {
            this.phase = 'half';
            this.say('intervalo');
        } else {
            this.phase = 'end';
            this.say('fim');
        }
    }

    secondHalf() {
        if (this.phase !== 'half') return;
        this.half = 2;
        this.clock = this.minutes * 60;
        this.kickoff(1 - this.firstKick);
    }

    /** Passa a posse com a bola onde está. Se parou na pequena área de alguém, quem repõe é o goleiro. */
    hand(team) {
        const { b } = this.w;
        for (const t of [0, 1]) if (inArea(b.x, b.y, t, SMALL)) return this.goalKick(t, 'goleiro');
        this.possess(team);
        this.barred = -1;
        return undefined;
    }

    judge() {
        const w = this.w, { log, b } = w, t = this.turn, o = 1 - t, { type, id } = this.before, shot = this.shot;
        this.shot = false;
        this.phase = 'ready';
        this.stats[t].posts += log.post ? 1 : 0;
        this.last = { team: t, id, shot, goal: false };
        if (log.lastKeeper === o && shot && log.goal < 0) this.stats[o].saves++;
        this.tidy();

        if (log.goal >= 0) {
            const own = log.goal === t, fair = own || (shot && !log.ownBefore && log.foul < 0);
            if (fair && !(own && (type === 'lateral' || type === 'meta'))) {
                const by = own ? o : t;
                this.score[by]++;
                this.last.goal = true;
                this.scorers.push({ team: by, id, own, half: this.half, clock: this.minutes * 60 - this.clock });
                this.say('gol', { by, own, id });
                this.kickoff(1 - by);
                return this.expire();
            }
            if (own) {
                this.setPiece('escanteio', o, side(o) * (FIELD.x - 10), 510 * (b.y < 0 ? -1 : 1));
                return this.expire();
            }
            if (log.foul < 0) {
                this.say('sem-anuncio');
                this.goalKick(o);
                return this.expire();
            }
        }
        if (log.foul >= 0) {
            this.stats[t].fouls++;
            const x = clamp(log.foulX, -FIELD.x + 40, FIELD.x - 40), y = clamp(log.foulY, -FIELD.y + 40, FIELD.y - 40);
            const penalty = inArea(x, y, t);
            this.say('apito', { penalty, id });
            if (penalty) this.setPiece('penalti', o, side(o) * (FIELD.x - SPOT), 0);
            else this.setPiece('falta', o, x, y);
            return this.expire();
        }
        if (!log.ball) {
            this.say('furada', { id });
            this.hand(o);
            return this.expire();
        }
        const lost = shot || log.ownBefore;
        if (log.ownBefore) this.say('prensa', { id });
        else if (shot) this.say(log.lastKeeper === o ? 'defesa' : log.post ? 'trave' : 'pra-fora', { id });
        if (log.out) {
            const { line, x, y } = log.out, last = log.last < 0 ? t : log.last, to = lost || !this.left ? o : 1 - last;
            if (line === 'lateral') this.setPiece('lateral', to, clamp(x, -FIELD.x + 40, FIELD.x - 40), Math.sign(y) * (FIELD.y + 20));
            else {
                // fundo de quem defende aquele lado: escanteio se foi ele, tiro de meta se foi o ataque
                const owner = log.out.side;
                if (to === owner) this.goalKick(owner);
                else {
                    this.stats[to].corners++;
                    this.setPiece('escanteio', to, side(to) * (FIELD.x - 10), Math.sign(y || 1) * (FIELD.y - 10));
                }
            }
            return this.expire();
        }
        if (inArea(b.x, b.y, o, SMALL) || (log.lastKeeper === o && inArea(b.x, b.y, o))) {
            this.goalKick(o, 'goleiro');
            return this.expire();
        }
        if (lost) {
            this.hand(o);
            return this.expire();
        }
        if (inArea(b.x, b.y, t, SMALL)) {
            if (this.left > 0) this.goalKick(t, 'goleiro');
            else this.setPiece('indireto', o, side(o) * (FIELD.x - SMALL.x - 5), b.y);
            return this.expire();
        }
        if (log.after && this.left > 3) {
            this.left = 3;
            this.say('encosto');
        }
        if (this.left <= 0) {
            this.say('estouro');
            this.setPiece('indireto', o, b.x, b.y);
            return this.expire();
        }
        const { left, solo } = this;
        this.possess(t, { keep: true });
        this.left = left;
        this.solo = solo;
        this.wait = 0;
        this.barred = type ? id : solo.id === this.barred ? id : -1;
        if (solo.n >= PER_BUTTON) this.say('troca-botao', { id });
        return this.expire();
    }

    /** Fim de lance: tira botões de dentro da meta e descola da borda (art. 32). */
    tidy() {
        for (const d of this.w.d) {
            const s = Math.sign(d.x);
            if (Math.abs(d.x) > FIELD.x - 5 && Math.abs(d.y) < GOAL.half + BUTTON.r) {
                d.x = s * (FIELD.x + BUTTON.r + 4);
                d.y = (d.y < 0 ? -1 : 1) * (GOAL.half + GOAL.post + BUTTON.r + 6);
            }
            d.x = clamp(d.x, -TABLE.x + BUTTON.r + 5, TABLE.x - BUTTON.r - 5);
            d.y = clamp(d.y, -TABLE.y + BUTTON.r + 5, TABLE.y - BUTTON.r - 5);
        }
    }

    expire() {
        if (this.clock === 0 && !this.shot) this.whistle();
    }
}
