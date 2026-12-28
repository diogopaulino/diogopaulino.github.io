// node --test tests/futebol-de-botao.mjs
import assert from 'node:assert/strict';
import test from 'node:test';

const src = f => import(`../labs/futebol-de-botao/src/${f}.js?v=1`);
const P = await src('physics'), M = await src('match'), A = await src('ai'), C = await src('cup'), D = await src('drills'), S = await src('store'), T = await src('teams');
const { BALL, BUTTON, FIELD, GOAL, KEEPER, TABLE } = P;

/** Mesa com os botões guardados na beirada de trás, longe de tudo. */
function bare() {
    const w = P.createWorld();
    w.d.forEach((d, i) => Object.assign(d, { x: -TABLE.x + 30 + (i % 10) * 50, y: i < 10 ? 570 : -570 }));
    M.ballAt(w, 0, 0);
    M.restKeeper(w, 0);
    M.restKeeper(w, 1);
    return w;
}

/** Joga até a regra devolver a vez; explode se o lance não acabar. */
function resolve(m, limit = 12000) {
    for (let i = 0; i < limit; i++) if (m.tick()) return;
    assert.fail('o lance não terminou em 12 s');
}

test('energia nunca cresce sem alguém empurrar', () => {
    const random = A.rng(7);
    for (let n = 0; n < 40; n++) {
        const w = P.createWorld();
        M.formation(w, n % 2);
        const id = Math.floor(random() * 20), a = random() * Math.PI * 2, v = 300 + random() * (P.VMAX - 300);
        P.flick(w, id, Math.cos(a) * v, Math.sin(a) * v, n % 3 === 0);
        let e = P.energy(w);
        const start = e;
        for (let i = 0; i < 4000 && !P.atRest(w); i++) {
            P.step(w);
            const now = P.energy(w);
            assert.ok(now <= e + start * 2e-4 + 1e-6, `lance ${n}, passo ${i}: ${e} → ${now}`);
            e = now;
        }
    }
});

test('na força máxima nada atravessa parede nem some da mesa', () => {
    const random = A.rng(21);
    for (let n = 0; n < 120; n++) {
        const w = bare(), a = random() * Math.PI * 2;
        Object.assign(w.d[0], { x: (random() - 0.5) * 1000, y: (random() - 0.5) * 700 });
        P.flick(w, 0, Math.cos(a) * P.VMAX, Math.sin(a) * P.VMAX);
        Object.assign(w.b, { x: 0, y: 300, vx: Math.sin(a) * 4200, vy: Math.cos(a) * 4200 });
        for (let i = 0; i < 6000 && !P.atRest(w); i++) {
            P.step(w);
            for (const d of w.d) {
                assert.ok(Math.abs(d.x) <= TABLE.x - BUTTON.r + 0.6 && Math.abs(d.y) <= TABLE.y - BUTTON.r + 0.6, `botão ${d.id} em ${d.x}, ${d.y}`);
            }
            assert.ok(Number.isFinite(w.b.x + w.b.y + w.b.z));
            if (w.b.live && w.b.z < TABLE.fence) assert.ok(Math.abs(w.b.x) <= TABLE.x + 1 && Math.abs(w.b.y) <= TABLE.y + 1, `bola em ${w.b.x}, ${w.b.y}`);
        }
        assert.ok(P.atRest(w), 'a mesa tem de parar');
    }
});

test('discos não terminam encavalados', () => {
    const w = P.createWorld();
    M.formation(w, 0);
    P.flick(w, 0, 2400, 300);
    P.run(w, 8);
    for (const a of w.d) for (const b of w.d) if (a.id < b.id) assert.ok(Math.hypot(a.x - b.x, a.y - b.y) > BUTTON.r * 2 - 0.6, `${a.id} e ${b.id}`);
});

test('mesma entrada, mesmo resultado', () => {
    const play = () => {
        const w = P.createWorld();
        M.formation(w, 0);
        P.flick(w, 0, 1900, 210, true);
        P.run(w, 8);
        return JSON.stringify([w.d, w.b]);
    };
    assert.equal(play(), play());
});

test('atrito de Coulomb: o botão anda v²/(2μg)', () => {
    const w = bare(), v = 700;
    M.ballAt(w, 0, -500);
    Object.assign(w.d[0], { x: -400, y: 0 });
    P.flick(w, 0, v, 0);
    P.run(w, 6);
    const far = w.d[0].x + 400, want = v * v / (2 * P.DECEL);
    assert.ok(Math.abs(far - want) / want < 0.03, `${far} mm, esperado ${want}`);
});

test('a mira manda a bola para onde se aponta', () => {
    let worst = 0;
    for (const deg of [-50, -30, -12, 0, 12, 30, 50]) {
        const w = bare(), a = deg * Math.PI / 180;
        Object.assign(w.d[0], { x: -170, y: 0 });
        const q = P.aim(w.d[0], w.b, Math.cos(a), Math.sin(a), 0.4);
        assert.ok(q?.ok, `sem lance para ${deg}°`);
        P.flick(w, 0, q.vx, q.vy);
        P.run(w, 0.6);
        worst = Math.max(worst, Math.abs(Math.atan2(w.b.y, w.b.x) - a) * 180 / Math.PI);
    }
    assert.ok(worst < 6, `erro de ${worst.toFixed(1)}°`);
});

test('chute entra no gol e a rede segura', () => {
    const w = bare();
    Object.assign(w.k[1], { x: 0, y: 400 });
    M.ballAt(w, 500, 0);
    Object.assign(w.d[0], { x: 420, y: 0 });
    const q = P.aim(w.d[0], w.b, 1, 0.05, 0.75);
    P.flick(w, 0, q.vx, q.vy);
    P.run(w, 6);
    assert.equal(w.log.goal, 1);
    assert.ok(w.b.x > FIELD.x && w.b.x < FIELD.x + GOAL.depth + 10, `bola em ${w.b.x}`);
});

test('cavada passa por cima do goleiro; rasteira não', () => {
    const shot = chip => {
        const w = bare();
        Object.assign(w.k[1], { x: 742, y: 0 });
        M.ballAt(w, 420, 0);
        Object.assign(w.d[0], { x: 330, y: 0 });
        let best = false;
        // acima de 0,9 o rebote no goleiro pode voltar no botão e pular por cima: vale, mas não é o que se mede aqui
        for (let p = 0.4; p <= 0.9; p += 0.02) {
            const t = P.cloneWorld(w), q = P.aim(t.d[0], t.b, 1, 0, p, chip);
            P.flick(t, 0, q.vx, q.vy, chip);
            P.run(t, 6);
            best ||= t.log.goal === 1;
        }
        return best;
    };
    assert.equal(shot(true), true);
    assert.equal(shot(false), false);
});

// ---------- regras ----------

function midfield() {
    const m = new M.Match({ minutes: 2, kickoff: 0 });
    m.restart = null;
    m.opened = true;
    m.taken = 3;
    m.w.d.forEach((d, i) => Object.assign(d, { x: -TABLE.x + 30 + (i % 10) * 50, y: i < 10 ? 570 : -570 }));
    M.ballAt(m.w, 100, 0);
    Object.assign(m.w.d[0], { x: 20, y: 0 });
    return m;
}

test('toque gasta posse e mantém a vez', () => {
    const m = midfield(), left = m.left, q = P.aim(m.w.d[0], m.w.b, 1, 0, 0.25);
    assert.ok(m.play(0, q.vx, q.vy));
    resolve(m);
    assert.equal(m.turn, 0);
    assert.equal(m.left, left - 1);
});

test('três toques seguidos esgotam o botão', () => {
    const m = midfield();
    for (let i = 0; i < M.PER_BUTTON; i++) {
        const q = P.aim(m.w.d[0], m.w.b, 1, 0, 0.12);
        assert.ok(m.legal().includes(0), `toque ${i + 1}`);
        m.play(0, q.vx, q.vy);
        resolve(m);
    }
    assert.ok(!m.legal().includes(0));
    assert.ok(m.legal().length > 0);
});

test('doze toques e a bola vira', () => {
    const m = midfield();
    m.left = 1;
    const q = P.aim(m.w.d[0], m.w.b, 1, 0, 0.12);
    m.play(0, q.vx, q.vy);
    resolve(m);
    assert.equal(m.turn, 1);
    assert.equal(m.left, M.MAX_TOUCHES);
});

test('furar entrega a bola', () => {
    const m = midfield();
    m.play(0, -500, 0);
    resolve(m);
    assert.equal(m.turn, 1);
    assert.ok(m.news.some(n => n.type === 'furada'));
});

test('acertar o adversário antes da bola é falta; na área, pênalti', () => {
    const foul = (x, from) => {
        const m = midfield();
        M.ballAt(m.w, x + 150, 0);
        Object.assign(m.w.d[0], { x: from, y: 0 });
        Object.assign(m.w.d[10], { x, y: 0 });
        m.play(0, x > from ? 1400 : -1400, 0);
        resolve(m);
        return m;
    };
    const a = foul(200, 80);
    assert.equal(a.turn, 1);
    assert.equal(a.stats[0].fouls, 1);
    assert.ok(a.news.some(n => n.type === 'apito' && !n.penalty));
    const m = midfield();
    M.ballAt(m.w, -700, 200);
    Object.assign(m.w.d[0], { x: -640, y: -60 });
    Object.assign(m.w.d[10], { x: -640, y: 60 });
    m.play(0, 0, 1200);
    resolve(m);
    assert.equal(m.turn, 1);
    assert.equal(m.restart?.type, 'penalti');
});

test('lateral para quem não chutou para fora', () => {
    const m = midfield();
    M.ballAt(m.w, 0, 480);
    Object.assign(m.w.d[0], { x: 0, y: 390 });
    const q = P.aim(m.w.d[0], m.w.b, 0, 1, 0.3);
    m.play(0, q.vx, q.vy);
    resolve(m);
    assert.equal(m.turn, 1);
    assert.equal(m.restart.type, 'lateral');
});

test('gol só vale avisado', () => {
    const go = shout => {
        const m = midfield();
        M.ballAt(m.w, 560, 0);
        Object.assign(m.w.d[0], { x: 480, y: 0 });
        assert.ok(m.canShoot());
        if (shout) {
            assert.ok(m.announce());
            assert.equal(m.phase, 'keeper');
            m.placeKeeper(FIELD.x - 20, 95);
            m.keeperReady();
        } else Object.assign(m.w.k[1], { x: FIELD.x - 20, y: 95 });
        const q = P.aim(m.w.d[0], m.w.b, 1, -0.06, 0.8);
        m.play(0, q.vx, q.vy);
        resolve(m);
        return m;
    };
    const yes = go(true);
    assert.deepEqual(yes.score, [1, 0]);
    assert.equal(yes.scorers.length, 1);
    assert.equal(yes.turn, 1, 'quem levou o gol sai jogando');
    const no = go(false);
    assert.deepEqual(no.score, [0, 0]);
    assert.ok(no.news.some(n => n.type === 'sem-anuncio'));
});

test('do campo de defesa não se pede a gol', () => {
    const m = midfield();
    M.ballAt(m.w, -100, 0);
    assert.equal(m.announce(), false);
});

test('goleiro não sai da pequena área', () => {
    const w = P.createWorld();
    for (const [x, y] of [[0, 0], [2000, 900], [-2000, -900]]) {
        const k = M.clampKeeper(w, 1, x, y, 0);
        assert.ok(k.x <= FIELD.x && k.x >= FIELD.x - P.SMALL.x && Math.abs(k.y) <= P.SMALL.y - KEEPER.hy + 0.01);
    }
});

test('segurar a bola demais perde a vez, e o relógio leva ao intervalo e ao fim', () => {
    const m = midfield();
    m.time(m.patience + 1, true);
    assert.equal(m.turn, 1);
    for (let i = 0; i < 400 && m.phase !== 'half'; i++) { m.time(1, false); if (m.phase === 'ready' && m.half === 1 && m.clock <= 0) m.time(1, false); }
    assert.equal(m.phase, 'half');
    m.secondHalf();
    assert.equal(m.half, 2);
    for (let i = 0; i < 400 && m.phase !== 'end'; i++) m.time(1, false);
    assert.equal(m.phase, 'end');
});

// ---------- IA ----------

/** Partida inteira de máquina contra máquina. Cada jogada custa 5 s de relógio, ritmo de gente. */
function duel(a, b, seed) {
    const m = new M.Match({ minutes: 2, kickoff: 0 }), random = A.rng(seed), level = [a, b];
    let plays = 0;
    while (m.phase !== 'end') {
        assert.ok(plays < 600, 'partida presa');
        if (m.phase === 'half') { m.secondHalf(); continue; }
        if (m.phase === 'keeper') {
            const t = 1 - m.turn, k = A.keeperSpot(m.w, t, A.LEVELS[level[t]].keeper, random, m.restart?.type === 'penalti');
            m.placeKeeper(k.x, k.y, k.a);
            m.keeperReady();
            continue;
        }
        m.time(5, false);
        if (m.phase !== 'ready') continue;
        const act = A.finish(A.think(A.snapshot(m), level[m.turn], (random() * 1e9) | 0));
        assert.ok(act, 'a IA sempre responde');
        plays++;
        if (act.announce) { assert.ok(m.announce(), 'pediu a gol fora de hora'); continue; }
        if (act.id < 0) { assert.ok(m.restart?.id < 0); m.throwIn(act.vx, act.vy, act.vz); } else {
            assert.ok(m.legal().includes(act.id), `botão ${act.id} não podia jogar`);
            const [vx, vy] = A.shake(act.vx, act.vy, A.LEVELS[level[m.turn]], random);
            assert.ok(m.play(act.id, vx, vy, act.chip));
        }
        resolve(m);
    }
    return m;
}

test('IA contra IA: só lance legal, chega ao apito e o placar é de gente', { timeout: 240000 }, () => {
    const goals = [];
    for (const [a, b, seed] of [['facil', 'facil', 1], ['medio', 'facil', 2], ['medio', 'medio', 3], ['dificil', 'medio', 4]]) {
        const m = duel(a, b, seed);
        goals.push(...m.score);
        assert.ok(Math.max(...m.score) <= 6, `${a} ${m.score} ${b}`);
    }
    assert.ok(goals.some(g => g > 0), 'alguém tem de marcar');
});

// ---------- campeonato, desafios e dados salvos ----------

test('tabela: sete rodadas, todos contra todos uma vez', () => {
    const cup = C.newCup('caramelo', 5), seen = new Set();
    assert.ok(C.validCup(cup));
    for (const r of cup.games) {
        assert.equal(new Set(r.flatMap(g => g.slice(0, 2))).size, 8);
        for (const [a, b] of r) seen.add([a, b].sort().join());
    }
    assert.equal(seen.size, 28);
});

test('campeonato: rodada fecha, soma pontos e resiste a recarregar', () => {
    let cup = C.newCup('meu', 11);
    for (let i = 0; i < C.ROUNDS; i++) {
        assert.ok(C.rival(cup));
        const again = JSON.parse(JSON.stringify(cup));
        C.closeRound(cup, 2, 1);
        C.closeRound(again, 2, 1);
        assert.deepEqual(cup, again);
        cup = S.parse(JSON.stringify({ cup })).cup;
        assert.ok(C.validCup(cup));
    }
    const rows = C.table(cup), me = rows.find(r => r.id === 'meu');
    assert.equal(me.p, 21);
    assert.equal(rows[0].id, 'meu');
    assert.equal(rows.reduce((s, r) => s + r.gp - r.gc, 0), 0);
    assert.equal(C.myGame(cup), null);
});

test('desafio: três erros encerram, acerto dá estrelas', () => {
    const m = new D.DrillMatch(D.DRILLS[0]);
    for (let i = 0; i < D.TRIES; i++) {
        assert.equal(m.phase, 'ready');
        m.play(0, -300, 0);
        resolve(m);
    }
    assert.equal(m.phase, 'end');
    assert.equal(m.stars, 0);
    let won = null;
    for (let y = 0.16; y <= 0.32 && !won; y += 0.01) for (let p = 0.5; p <= 1 && !won; p += 0.05) {
        const t = new D.DrillMatch(D.DRILLS[0]), q = P.aim(t.w.d[0], t.w.b, 1, y, p);
        t.play(0, q.vx, q.vy);
        resolve(t);
        if (t.stars) won = t;
    }
    assert.equal(won?.stars, 3);
});

test('dado salvo estragado vira o padrão', () => {
    for (const bad of ['', '{', '[]', 'null', '{"level":"x","volume":"9","drills":3,"record":1}']) {
        const s = S.parse(bad);
        assert.equal(s.level, 'facil');
        assert.equal(s.volume, 70);
        assert.deepEqual(s.record, { v: 0, e: 0, d: 0 });
    }
    const t = T.cleanTeam({ name: '  <b>Zé</b>  da   Bola  '.repeat(3), c1: 'red', material: 'ouro' });
    assert.ok(t.name.length <= 24 && /^#/.test(t.c1) && t.material === 'galalite' && t.short.length === 3);
});
