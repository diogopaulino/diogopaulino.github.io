import './santos-three.mjs';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

const { CHUTES, GOLPES, SERIES, SOCOS, damage, fight, height, outcome, pick, recoil, unclench } = await import('../labs/santos-orla-3d/src/golpes.js');
const { Reacoes, fallPose } = await import('../labs/santos-orla-3d/src/queda.js');
const { createHuman } = await import('../labs/shared/gfx/human.js');
const { Vector3, MeshBasicMaterial } = await import('three');
const { parseAvatar, createAvatarHuman } = await import('../labs/santos-orla-3d/src/avatars.js');
const { Impact } = await import('../labs/santos-orla-3d/src/acao.js');
const { warpZ, worldGroundY } = await import('../labs/santos-orla-3d/src/config.js');

/** Sorteio repetível. */
const dice = (seed) => () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
const person = (body = {}) => ({ hp: 100, body, fall: null });

/** Bate em sequência até a pessoa não levantar. Devolve quantos golpes e como terminou. */
function beat(list, rnd, p = person()) {
    for (let n = 1; n < 40; n++) {
        const kind = p.fall ? 'chao' : list[(n - 1) % list.length];
        const end = outcome(p, kind, damage(kind, p, {}, rnd), {}, rnd);
        if (end === 'out' || end === 'dead') return { n, end };
        p.fall = end === 'down' ? {} : null;
    }
    return { n: 40, end: 'stand' };
}

test('uma sequência de socos derruba de vez em poucos golpes, às vezes em um só', () => {
    const rnd = dice(77), runs = Array.from({ length: 4000 }, () => beat(SOCOS, rnd));
    const mean = runs.reduce((a, r) => a + r.n, 0) / runs.length;
    assert.ok(mean > 2.8 && mean < 5.2, 'média de ' + mean.toFixed(2));
    const one = runs.filter((r) => r.n === 1).length / runs.length;
    assert.ok(one > 0.002 && one < 0.05, 'um jab raramente apaga');
    const dead = runs.filter((r) => r.end === 'dead').length / runs.length;
    assert.ok(dead > 0.2 && dead < 0.65, 'parte morre e parte só apaga: ' + dead.toFixed(2));
    assert.ok(runs.every((r) => r.n <= 9));
});

test('nem todo golpe derruba e quem só caiu ainda tem vida', () => {
    const rnd = dice(5), count = { stand: 0, down: 0, out: 0, dead: 0 };
    for (let i = 0; i < 3000; i++) {
        const p = person(), end = outcome(p, 'direto', damage('direto', p, {}, rnd), {}, rnd);
        count[end]++;
        if (end === 'down') assert.ok(p.hp > 0);
        if (end === 'out') assert.ok(p.hp <= 0);
    }
    assert.ok(count.stand > 2200 && count.down > 200 && count.out > 60 && count.dead > 0, JSON.stringify(count));
});

test('porte, força, contragolpe, ritmo e defesa mudam o dano', () => {
    const mid = () => 0.5, base = damage('direto', person(), {}, mid);
    assert.ok(damage('direto', person({ muscle: 1 }), {}, mid) < base);
    assert.ok(damage('direto', person({ old: true }), {}, mid) > base);
    assert.ok(damage('direto', person(), { power: 1 }, mid) > base * 1.5);
    assert.ok(Math.abs(damage('direto', person(), { counter: true }, mid) - base * 1.4) < 1e-9);
    assert.ok(Math.abs(damage('direto', person(), { perfect: true }, mid) - base * 1.25) < 1e-9);
    assert.ok(Math.abs(damage('direto', person(), { block: true }, mid) - base * 0.25) < 1e-9);
});

test('quem apagou morre se continuar apanhando', () => {
    const p = { hp: 0, body: {}, fall: { out: true, dead: true } };
    assert.equal(outcome(p, 'chao', 12, {}, () => 0.9), 'out');
    assert.equal(outcome(p, 'chao', 20, {}, () => 0.9), 'dead');
});

test('no contato a mão e o pé chegam ao ponto do alvo', () => {
    for (const kind of [...SOCOS, ...CHUTES, 'chao', 'pisao']) {
        const h = createHuman({ height: 1.75 });
        const g = GOLPES[kind], reach = g.reach * 0.85 - 0.12;
        fight(h, { blow: kind, u: g.at, reach, high: height(kind) });
        h.object.updateMatrixWorld(true);
        const end = g.foot ? h.bones.footR : g.hand > 0 ? h.bones.handL : h.bones.handR;
        const at = end.getWorldPosition(new Vector3());
        assert.ok(Math.hypot(at.y - height(kind), at.z - reach) < 0.16, `${kind}: ${at.y.toFixed(2)} m de altura a ${at.z.toFixed(2)} m`);
        const foot = h.bones.footL.getWorldPosition(new Vector3());
        assert.ok(foot.y < 0.14, kind + ' mantém o pé de apoio no chão');
        for (const zone of ['head', 'gut', 'leg']) recoil(h.bones, zone, 0.4, 1, 1);
        for (const b of Object.values(h.bones)) assert.ok(Number.isFinite(b.quaternion.x));
    }
});

test('o punho abre quando a briga acaba', () => {
    const h = createHuman({ height: 1.75 });
    fight(h, { k: 1 });
    assert.notEqual(h.bones.handL.scale.y, 1);
    for (let i = 0; i < 4; i++) unclench();
    assert.equal(h.bones.handL.scale.y, 1);
});

test('chute na hora de levantar devolve a pessoa ao chão sem salto', () => {
    const r = new Reacoes(), h = createHuman({ height: 1.75 });
    const p = { h };
    const step = () => { r.begin(1 / 60, null, { solid: () => false }); h.object.position.set(0, 0, 0); r.register(p); if (p.fall) fallPose(p); return h.bones.hips.position.y; };
    step();
    assert.ok(r.hit(p, 'person', 1, 0, 4, 'punch'));
    while (p.fall.age < p.fall.duration - 0.7) step();
    const high = step();
    assert.ok(high > 0.3, 'já estava subindo');
    p.fall.jolt = { at: p.fall.age, dx: 1, dz: 0 };
    p.fall.duration = p.fall.age + 4;
    let last = high;
    for (let i = 0; i < 40; i++) {
        const y = step();
        assert.ok(Math.abs(y - last) < 0.09, 'quadril saltou ' + Math.abs(y - last).toFixed(3));
        last = y;
    }
    assert.ok(last < 0.35, 'voltou ao chão');
    let down = 0;
    r.forEachDown(() => down++);
    assert.equal(down, 1);
});

test('um botão só: a sequência mistura socos e chute, e quem caiu leva chute', () => {
    for (let serie = 0; serie < SERIES.length; serie++) {
        const blows = [0, 1, 2, 3].map((combo) => pick(combo, serie));
        assert.equal(blows.filter((b) => CHUTES.includes(b)).length, 1);
        assert.equal(blows.filter((b) => SOCOS.includes(b)).length, 3);
        assert.ok(SOCOS.includes(blows[0]));
    }
    assert.equal(pick(0, 0, { rush: true }), 'frontal');
    for (const combo of [0, 1, 2]) assert.ok(['chao', 'pisao'].includes(pick(combo, 1, { low: true, rush: true })));
});

const { Luta } = await import('../labs/santos-orla-3d/src/luta.js');

test('o toque no ritmo é guardado antes e depois do contato, mas errar não dá bônus', () => {
    function chain(late, hit, fresh = true) {
        let next;
        const jab = GOLPES.jab;
        const app = {
            player: {}, patrol: { punch() {} }, audio: {}, rig: { reducedMotion: true },
            actionKit: { cast: { close: () => hit }, react() {} }
        };
        const fight = Object.assign(Object.create(Luta.prototype), {
            app, blow: { kind: 'jab', t: jab.at * jab.dur + late, hit: late >= 0 && hit },
            launch(perfect) { next = perfect; }
        });
        fight.attack(fresh);
        for (let i = 0; i < 30 && fight.blow; i++) {
            fight.attack(false);
            fight.swingOn(1 / 60);
        }
        return next;
    }
    assert.equal(chain(-.04, true), true);
    assert.equal(chain(.06, true), true);
    assert.equal(chain(-.04, false), false);
    assert.equal(chain(.06, true, false), false);
    assert.equal(chain(.17, true), false);
});

test('só dois batem e uma queda cancela o golpe em curso', () => {
    const fighter = x => ({ flee: { x, z: 0, foe: { role: 'briga' } } });
    const p = fighter(1), q = fighter(2), r = fighter(3);
    const foes = new Set([q, r, p]), turns = new Set();
    const fight = Object.assign(Object.create(Luta.prototype), { app: { player: { x: 0, z: 0 } }, foes, turns });
    fight.chooseTurns();
    assert.deepEqual([...turns], [p, q]);
    q.flee.foe.swing = { kind: 'jab' };
    r.flee.x = .5;
    fight.chooseTurns();
    assert.deepEqual([...turns], [q, r], 'o terceiro não ganha um ataque extra ao se aproximar');
    q.fall = {};
    fight.chooseTurns();
    assert.equal(q.flee.foe.swing, null);
    assert.deepEqual([...turns], [r, p]);
    p.gone = true;
    fight.chooseTurns();
    assert.deepEqual([...turns], [r]);
    assert.equal(foes.has(p), false);
    fight.reset();
    assert.equal(turns.size, 0);
});

test('o jab acompanha a altura da guarda e não vira de costas ao recuar', () => {
    for (const scale of [.92, 1.05]) {
        const human = createHuman({ height: 1.75 }), mesh = human.object;
        const player = { human, mesh, x: 0, y: 0, z: 0, yaw: 0, speed: 4.5 };
        const mark = { scale, h: { object: { position: new Vector3(.95, -.03, 0) } }, flee: { foe: { role: 'briga' } } };
        const blow = { kind: 'jab', t: GOLPES.jab.dur * GOLPES.jab.at - .01, mark };
        const app = { player, actionKit: {}, patrol: { prison: {} }, time: 1 };
        const fight = Object.assign(Object.create(Luta.prototype), { app, foes: new Set(), stance: 1, blow, facing: Math.PI / 2 });
        mesh.rotation.y = -Math.PI / 2;
        fight.swingOn(.005);
        fight.body(1 / 60);
        mesh.updateMatrixWorld(true);
        const hand = human.bones.handL.getWorldPosition(new Vector3());
        assert.ok(hand.x > .75 && Math.abs(hand.z) < .05, 'o braço aponta para o alvo');
        assert.ok(Math.abs(hand.y - (1.52 * scale - .03)) < .05, 'o punho alcança a guarda');
    }
});

test('avatar do visitante transfere o peso, mantém o apoio e recolhe o joelho antes de pousar', () => {
    const file = readFileSync(new URL('../labs/santos-orla-3d/assets/gente/visitante.bin', import.meta.url));
    const h = createAvatarHuman(parseAvatar(file.buffer), { height: 1.78, material: new MeshBasicMaterial() });
    const at = (name) => h.bones[name].getWorldPosition(new Vector3());
    for (const kind of Object.keys(GOLPES)) {
        const g = GOLPES[kind], limb = g.foot ? 'footR' : g.hand > 0 ? 'handL' : 'handR';
        const high = height(kind) - (g.zone === 'head' ? .08 : 0);
        const reach = .82 * g.reach * h.object.scale.y - .12;
        let previous;
        for (let i = 0; i <= 100; i++) {
            const u = i / 100;
            fight(h, { blow: kind, u, high, reach, plant: 1 });
            const end = at(limb), foot = at('footL');
            assert.ok(Math.abs(foot.y - .085) < .02, kind + ' mantém o tornozelo de apoio');
            if (previous) assert.ok(previous.distanceTo(end) < .12, kind + ' sem salto de pose');
            previous = end;
            if (u === g.at) {
                assert.ok(at('hips').z > .09, kind + ' transfere o peso para frente');
                assert.ok(Math.hypot(end.y - high, end.z - reach) < .045, kind + ' alcança a altura e distância previstas');
            }
            if (u === .7 && g.foot) assert.ok(end.y > .3 && end.z < reach - .2, kind + ' recolhe com o pé no ar');
            if (u === 1 && g.foot) assert.ok(end.y < .12 && end.z < -.18, kind + ' volta à base');
        }
    }
});

/** Duas pessoas na mesma calçada, com a seleção e a linha de contato do jogo. */
function duel(kind = 'jab', d = .88) {
    const z = warpZ(0, 0), y = worldGroundY(0, z);
    const player = { x: 0, y, z, look: Math.PI / 2, space: { solid: () => false } };
    const foe = { role: 'briga', t: 1, orbit: 1, wait: 10, vx: 0, vz: 0 };
    const p = {
        h: { object: { position: new Vector3(d, y, z) } }, flee: { x: d, y, z, yaw: -Math.PI / 2, foe },
        thug: true, hp: 100, scale: 1, who: 83
    };
    const life = { spared: () => false, engage: () => true, forEachTarget: visit => visit(p, 'person') };
    const traffic = { cars: [], forEachParked() {} };
    const log = [];
    const app = {
        player, world: { blockers: () => [], parts: { life, traffic } }, patrol: { state: { officers: [] }, punch() {} },
        effects: { blood() {} }, audio: { whiff() { log.push('ar'); }, blow(v, foot, guard) { log.push(guard ? 'defesa' : 'golpe'); } },
        rig: { reducedMotion: true }
    };
    const blow = { t: 0, kind, mark: p };
    const duel = app.brawl = Object.assign(Object.create(Luta.prototype), {
        app, life, blow, facing: player.look, rank: 0, foes: new Set([p]), turns: new Set([p]), stance: 1, hp: 100
    });
    app.actionKit = { cast: new Impact(app), react() { duel.strike(p, 'person', 1, 0, blow); } };
    return { duel, p, player, foe, blow, log };
}

test('o dano ocorre uma vez no contato e o recuo respeita a parede, mesmo em quadros longos', t => {
    t.mock.method(Math, 'random', () => .98);
    for (const dt of [1 / 120, 1 / 30, .05]) {
        const { duel: b, p, blow, log } = duel('direto');
        const hit = GOLPES.direto.at * GOLPES.direto.dur;
        const start = p.flee.x;
        while (blow.t + dt < hit) b.swingOn(dt);
        assert.equal(p.hp, 100);
        b.swingOn(dt);
        assert.equal(blow.t, hit);
        assert.ok(p.hp < 100);
        assert.equal(p.flee.x, start, 'sem teleporte no contato');
        const wall = start + .085;
        for (let i = 0; i < .5 / dt; i++) {
            b.swingOn(dt);
            b.move(p, dt, x => x < wall);
            p.stagger.t += dt;
        }
        assert.ok(p.flee.x > start && p.flee.x < wall);
        assert.deepEqual(log, ['golpe']);
    }
});

test('distância, giro, desnível e um obstáculo no arco lateral podem fazer o golpe passar no vazio', () => {
    for (const how of ['distância', 'giro', 'altura', 'arco']) {
        const { duel: b, p, player, blow, log } = duel('cruzado');
        const pos = p.h.object.position;
        b.swingOn(.18);
        if (how === 'distância') pos.x = 1.15;
        if (how === 'giro') pos.x = -.88;
        if (how === 'altura') pos.y += .8;
        if (how === 'arco') {
            player.space.solid = (x, z, r) => Math.hypot(x - .38, z - player.z + .3) < r + .04;
            assert.ok(b.app.actionKit.cast.meleeLine(pos), 'a linha reta está livre');
        }
        b.swingOn(.04);
        assert.deepEqual(log, ['ar'], how);
        assert.equal(p.hp, 100);
        if (how === 'arco') assert.ok(blow.reach < .38, 'encurta também a pose');
    }
});

test('a defesa cobre a frente e o revide recolhe sem perseguir o alvo depois do contato', () => {
    for (const how of ['frente', 'costas', 'esquiva', 'obstáculo']) {
        const { duel: b, foe, p, player, log } = duel();
        const w = foe.swing = { kind: 'frontal', t: 0 };
        b.guarding = true;
        if (how === 'costas') b.facing = -Math.PI / 2;
        if (how === 'esquiva') p.flee.yaw = Math.PI / 2;
        if (how === 'obstáculo') player.space.solid = x => x > .3 && x < .5;
        w.t = GOLPES.frontal.dur * GOLPES.frontal.at - .001;
        b.move(p, 1 / 60, () => true);
        assert.deepEqual(log, [how === 'frente' ? 'defesa' : how === 'costas' ? 'golpe' : 'ar'], how);
        const last = [w.reach, w.high, p.flee.yaw];
        player.z += 2;
        player.y += .4;
        for (let i = 0; i < 7; i++) b.move(p, 1 / 60, () => true);
        assert.deepEqual([w.reach, w.high, p.flee.yaw], last);
        assert.equal(log.length, 1);
    }
});

test('o adversário escolhe o golpe pela distância e o carro limita o recuo como o piso', t => {
    t.mock.method(Math, 'random', () => .98);
    for (const [d, kind] of [[.82, 'gancho'], [.96, 'rodado'], [1.14, 'frontal']]) {
        const { duel: b, p, foe } = duel('jab', d);
        foe.wait = 0;
        b.move(p, 1 / 60, () => true);
        assert.equal(foe.swing.kind, kind);
    }
    const { duel: b, p, player } = duel();
    const start = p.flee.x;
    player.blockers = [{ x0: start + .34, x1: start + 2, z0: player.z - 1, z1: player.z + 1 }];
    b.strike(p, 'person', 1, 0, b.blow);
    for (let i = 0; i < 20; i++) {
        b.move(p, 1 / 60, () => true);
        p.stagger.t += 1 / 60;
    }
    assert.ok(p.flee.x > start && p.flee.x < start + .06);
});

test('o agente interrompido não retoma o soco ao sair do atordoamento', t => {
    t.mock.method(Math, 'random', () => .98);
    const { duel: b, p, player, log } = duel();
    const h = createHuman({ height: 1.75 });
    h.object.position.copy(p.h.object.position);
    Object.assign(p, { h, x: .88, z: player.z, yaw: -Math.PI / 2, flee: null, ready: true });
    b.app.patrol.prison = {};
    b.busy = 6;
    p.blow = { kind: 'direto', t: .08 };
    b.strike(p, 'officer', 1, 0, b.blow);
    assert.equal(p.blow, null);
    p.stagger = null;
    for (let i = 0; i < 12; i++) b.baton(p, 1 / 60);
    assert.deepEqual(log, ['golpe'], 'sem revide atrasado');
    p.blow = { kind: 'direto', t: .18 };
    b.baton(p, 1 / 60);
    assert.deepEqual(log, ['golpe', 'golpe']);
    p.yaw = 0;
    b.baton(p, 1 / 60);
    assert.equal(h.object.rotation.y, -Math.PI / 2, 'o braço termina na direção do contato');
});

test('toque rápido ou tecla nova reserva só um golpe e deixa o chute voltar à base', t => {
    t.mock.method(Math, 'random', () => .98);
    const { duel: b, blow } = duel('frontal');
    b.attack(false);
    assert.ok(!b.next, 'um quadro de botão preso não emenda');
    b.attack(true);
    b.attack(true);
    assert.equal(b.next.perfect, false);
    const calls = [];
    b.launch = perfect => calls.push(perfect);
    for (let i = 0; i < 60; i++) b.swingOn(1 / 60);
    assert.deepEqual(calls, [false]);
    assert.ok(blow.t / GOLPES.frontal.dur >= .9);
});
