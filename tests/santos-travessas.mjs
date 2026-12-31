import './santos-three.mjs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { warpZ } from '../labs/santos-orla-3d/src/config.js';
import { driveCar, driver, placeInStreet, returnLane } from '../labs/santos-orla-3d/src/direcao.js';
import { sideStreets } from '../labs/santos-orla-3d/src/ruas.js';
import { SolidMap } from '../labs/santos-orla-3d/src/space.js';
import { TRAVESSAS, nextStreet, streetAt, streetPoint } from '../labs/santos-orla-3d/src/travessas.js';

const { occupyCity } = await import('../labs/santos-orla-3d/src/city.js');
const street = TRAVESSAS.find(s => s.name === 'Rua Marcílio Dias');
function approach(s = street) {
    const x = s.x + 9;
    return Object.assign(driver(x, -1, 4.5, 1.84), {
        kind: 2, cz: -24.5, z: warpZ(x, -24.5), pullingOut: false
    });
}

test('há caminho de ida e volta entre as fachadas, árvores e vagas de cada transversal', () => {
    assert.ok(TRAVESSAS.length >= 25);
    assert.equal(new Set(TRAVESSAS.map(s => s.id)).size, TRAVESSAS.length);
    const parked = sideStreets().cars;
    for (const s of TRAVESSAS) {
        assert.ok(s.length >= 30 && s.length <= 100);
        const map = new SolidMap(s.x - 88);
        occupyCity(map);
        const space = { solid: map.hit.bind(map) };
        const cars = parked.filter(c => Math.abs(c.x - s.x) < 65).map(c => ({ ...c, wid: 1.84, len: 4.5 }));
        const c = approach(s);
        assert.equal(nextStreet(c)?.id, s.id, s.name);
        for (let i = 0; i < 520 && !c.end; i++) {
            driveCar(c, 1 / 30, { forward: 1, strafe: c.street ? 0 : 1 }, cars, space);
            assert.equal(c.contact, false, s.name + ' na ida');
        }
        assert.equal(c.street?.id, s.id, s.name);
        assert.equal(c.depth, s.length - 4);
        assert.equal(c.v, 0);
        assert.equal(streetAt(c.x, c.z)?.id, s.id);
        assert.ok(returnLane(c, cars));
        for (let i = 0; i < 520 && c.street; i++) {
            driveCar(c, 1 / 30, { forward: 1 }, cars, space);
            assert.equal(c.contact, false, s.name + ' na volta');
        }
        assert.equal(c.street, null, s.name);
        assert.ok(c.x < s.x && c.dir === -1 && c.pullingOut);
    }
});

test('só o comando de virar à direita até 36 km/h leva o carro para a rua lateral', () => {
    for (const [kind, speed, steer] of [[2, 6, 0], [2, 12, 1], [3, 6, 1]]) {
        const c = Object.assign(approach(), { kind, v: speed });
        for (let i = 0; i < 50; i++) driveCar(c, 1 / 30, { forward: 1, strafe: steer }, []);
        assert.ok(!c.street && c.x < street.x);
    }
});

test('esterço na rua, parada antes do obstáculo e saída pela mesma curva em marcha a ré', () => {
    const c = approach();
    const wall = { solid: (x, z, r) => z - r < street.z - 30 };
    assert.ok(placeInStreet(c, street, 6, false, 0, [], wall));
    for (let i = 0; i < 35; i++) driveCar(c, 1 / 30, { forward: 1, strafe: 1 }, [], wall);
    assert.ok(c.offset > 0 && !returnLane(c, []));
    for (let i = 0; i < 100 && !c.contact; i++) driveCar(c, 1 / 30, { forward: 1 }, [], wall);
    assert.ok(c.contact && c.impact > 5 && c.v === 0);
    assert.ok(c.depth > 25 && c.depth < 30);
    for (let i = 0; i < 330 && c.street; i++) driveCar(c, 1 / 30, { forward: -1 }, [], wall);
    assert.equal(c.street, null);
    assert.ok(c.x > street.x && !c.v);
});

test('só reabre um carro nas posições livres de uma transversal', () => {
    const c = approach();
    const parked = { ...streetPoint(street, 25), len: 4.36, wid: 1.84 };
    assert.equal(placeInStreet(c, street, 25, true, 0, [parked]), false);
    assert.equal(placeInStreet(c, street, 2, false, 0, []), false);
    assert.equal(placeInStreet(c, street, 16, true, 0, [parked]), true);
    assert.ok(c.outbound && c.v === 0 && Math.cos(c.yaw) > .8);
});

test('ao assumir um carro em vaga lateral, a assistência sai da fila antes de avançar', () => {
    for (const outbound of [true, false]) for (const side of [-1, 1]) {
        const c = approach();
        const sign = outbound ? -1 : 1;
        const offset = side * 2.95;
        const parked = [1, -1].map(dir => ({
            ...streetPoint(street, 45 + 6.1 * dir, offset), len: 4.5, wid: 1.84
        }));
        assert.ok(placeInStreet(c, street, 45, outbound, offset, parked));
        for (let i = 0; i < 95; i++) driveCar(c, 1 / 30, { forward: 1 }, parked);
        assert.ok(sign * (c.depth - 45) > 12 && c.v > 5 && !c.damage);
        assert.equal(c.offset, 0);
    }
});
