import './santos-three.mjs';
import assert from 'node:assert/strict';
import { test } from 'node:test';

const { CHUTES, GOLPES, SERIES, SOCOS, damage, fight, height, outcome, pick, recoil, unclench } = await import('../labs/santos-orla-3d/src/golpes.js');
const { Reacoes, fallPose } = await import('../labs/santos-orla-3d/src/queda.js');
const { createHuman } = await import('../labs/shared/gfx/human.js');
const { Vector3 } = await import('three');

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
