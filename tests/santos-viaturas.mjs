import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createDispatch, isBike, laneClear } from '../labs/santos-orla-3d/src/viaturas.js';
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

test('motos vêm primeiro, os carros só a partir de duas estrelas e todos entram longe do jogador', () => {
    const { cars, fleet, state, tick } = scene();
    assert.deepEqual(cars.map(p => p.dir), [1, -1]);
    const sizes = [];
    for (let level = 1; level <= 5; level++) {
        state.level = level;
        for (let i = 0; i < 4; i++) tick(6.5);
        sizes.push(fleet.patrols.length);
        for (const p of fleet.patrols) {
            assert.ok(p.police && cars.includes(p));
            assert.ok(Math.abs(p.x) >= 55);
            assert.equal(p.z, warpZ(p.x, p.cz));
        }
        const called = fleet.patrols.filter(p => p.responding);
        if (level === 1) assert.ok(called.length && called.every(p => isBike(p.unit)), 'uma estrela é só com as motos');
        else assert.ok(called.some(p => !isBike(p.unit)));
        const cutter = fleet.patrols.find(p => p.unit === 5);
        assert.equal(cutter?.role, level >= 3 ? 'block' : undefined);
    }
    assert.deepEqual(sizes, [4, 5, 6, 7, 8]);
    const chaser = cars.find(p => p.unit === 2), cutter = cars.find(p => p.unit === 5);
    assert.equal(chaser.role, 'chase');
    cutter.x = 84;
    tick();
    assert.ok(cutter.stopGap < 30);
    state.seen = false;
    tick();
    assert.equal(chaser.role, 'search');
    assert.equal(cutter.blockAt, null);
    state.level = 0;
    tick();
    assert.ok(fleet.patrols.every(p => !p.responding));
});

test('com crime grave logo de cara, a dupla de motos ainda chega antes dos carros', () => {
    const { fleet, state, tick } = scene();
    state.level = 3;
    const order = [];
    for (let t = 0; t < 20; t += 0.1) {
        tick(0.1);
        for (const p of fleet.patrols) if (p.responding && !order.includes(p.unit)) order.push(p.unit);
    }
    assert.deepEqual(order.slice(0, 2), [2, 3]);
    assert.ok(order.length > 3);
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
