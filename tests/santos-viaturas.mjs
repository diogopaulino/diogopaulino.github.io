import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createDispatch, laneClear } from '../labs/santos-orla-3d/src/viaturas.js';
import { warpZ } from '../labs/santos-orla-3d/src/config.js';

function scene() {
    const lanes = [-10.9167, -20.7833, -7.75, -23.95].map((z, i) => ({ z, dir: i % 2 ? -1 : 1 }));
    for (let i = 0; i < 4; i++) lanes[i].other = lanes[i ^ 2];
    const cars = [];
    const fleet = createDispatch(cars, lanes, 300, () => ({ rect: {}, len: 4.36, wid: 1.84 }));
    const state = { x: 0, z: warpZ(0, -7.75), dir: 1, seen: true, level: 0 };
    fleet.setPursuit(state);
    const tick = (dt = 1 / 30) => fleet.update(0, dt, 0, true, []);
    tick();
    return { lanes, cars, fleet, state, tick };
}

test('rondas nos dois sentidos e reforços espaçados por estrela fora do raio do jogador', () => {
    const { cars, fleet, state, tick } = scene();
    assert.deepEqual(cars.map(p => p.dir), [1, -1]);
    for (let level = 1; level <= 5; level++) {
        state.level = level;
        tick(6.5);
        assert.equal(fleet.patrols.length, level + 2);
        for (const p of fleet.patrols) {
            assert.ok(p.police && cars.includes(p));
            assert.ok(Math.abs(p.x) >= 55);
            assert.equal(p.z, warpZ(p.x, p.cz));
        }
        assert.equal(cars[2].role, 'chase');
        if (level === 2) assert.equal(cars[3].role, 'intercept');
        if (level >= 3) assert.equal(cars[3].role, 'block');
    }
    cars[3].x = 84;
    tick();
    assert.ok(cars[3].stopGap < 30);
    state.seen = false;
    tick();
    assert.equal(cars[2].role, 'search');
    assert.equal(cars[3].blockAt, null);
    state.level = 0;
    tick();
    assert.ok(fleet.patrols.every(p => !p.responding));
});

test('nenhum reforço parte enquanto a central ainda está respondendo', () => {
    const { fleet, state, tick } = scene();
    state.level = 3;
    state.reply = 5;
    tick(8);
    assert.equal(fleet.patrols.filter(p => p.unit >= 2).length, 0);
    state.reply = 0;
    tick();
    assert.equal(fleet.patrols.filter(p => p.unit >= 2).length, 1);
    tick(1.5);
    assert.equal(fleet.patrols.filter(p => p.unit >= 2).length, 1, 'o segundo reforço não chega colado no primeiro');
    tick(4);
    assert.equal(fleet.patrols.filter(p => p.unit >= 2).length, 2);
});

test('a equipe desembarcada mantém o carro parado e viatura tomada deixa a busca', () => {
    const { cars, fleet, state, tick } = scene();
    state.level = 1;
    tick();
    const p = cars[2];
    p.x = -7;
    p.deployed = true;
    tick();
    assert.equal(p.v, 0);
    assert.equal(p.role, 'foot');
    state.level = 0;
    tick(5);
    assert.ok(p.deployed);
    tick(6);
    assert.ok(!p.deployed);
    fleet.take(p);
    assert.ok(!cars.includes(p) && !fleet.patrols.includes(p));
    assert.equal(p.rect.x0, 1e9);
});

test('reforços não entram no caminho de um veículo rápido nem de uma troca em curso', () => {
    const { lanes } = scene();
    const car = { x: -295, v: 26, len: 4, lane: lanes[0], from: lanes[2] };
    for (const lane of [lanes[0], lanes[2]]) {
        assert.equal(laneClear(-267, lane, [car], 600), false);
        assert.equal(laneClear(299, lane, [car], 600), false);
        assert.equal(laneClear(-240, lane, [car], 600), true);
    }
});
