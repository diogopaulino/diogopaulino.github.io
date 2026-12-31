import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CROSSINGS, PLACES, WALK_EAST, WALK_WEST, ZONES, unwarpZ } from '../labs/santos-orla-3d/src/config.js';
import { requestFare, STOP_RADIUS } from '../labs/santos-orla-3d/src/taxi.js';

function sedan(x = PLACES.bandeiras.x, dir = 1) {
    return { x, dir, v: 0, passenger: false, impact: 0 };
}

test('chamadas nas duas pistas não pedem parada sobre faixa nem destino além da avenida', () => {
    for (const dir of [1, -1]) {
        let count = 0;
        for (let x = WALK_WEST; x < WALK_EAST; x += 37) {
            const car = sedan(x, dir);
            car.v = 18;
            const trip = requestFare(car, count);
            if (!trip) continue;
            count++;
            assert.ok((trip.pickup.x - x) * dir > 0);
            assert.ok((trip.drop.x - trip.pickup.x) * dir > 0);
            const [min, max] = dir > 0 ? ZONES.roadS : ZONES.roadN;
            for (const s of [trip.pickup, trip.drop]) {
                const cz = unwarpZ(s.x, s.z);
                assert.ok(s.x > WALK_WEST && s.x < WALK_EAST && cz > min && cz < max);
                assert.ok(!CROSSINGS.some((c) => Math.abs(c - s.x) < STOP_RADIUS));
            }
        }
        assert.ok(count > 150);
    }
    assert.equal(requestFare(sedan(WALK_WEST, -1), 0), null);
    assert.equal(requestFare(sedan(WALK_EAST), 0), null);
});

test('o passageiro espera fora dos obstáculos e só embarca após parada contínua na pista certa', () => {
    const car = sedan();
    const trip = requestFare(car, 0, { solid: (x) => x < car.x + 80 });
    assert.ok(trip.pickup.x >= car.x + 80);
    car.x = trip.pickup.x;
    car.dir = -1;
    assert.equal(trip.update(car, 1, false), undefined);
    car.dir = 1;
    trip.update(car, 0.65, false);
    car.v = 1;
    trip.update(car, 0.5, false);
    car.v = 0;
    trip.update(car, 0.7, false);
    assert.equal(car.passenger, false);
    assert.equal(trip.update(car, 0.15, false), 'pickup');
    assert.equal(trip.target, trip.drop);
    assert.ok(car.passenger);
});

test('o trajeto rende uma única tarifa, com bônus só sem batidas ou sinal vermelho', () => {
    for (const event of ['impact', 'red', null]) {
        const car = sedan(0, -1);
        const trip = requestFare(car, 1);
        car.x = trip.pickup.x;
        assert.equal(trip.update(car, 0.85, false), 'pickup');
        if (event === 'impact') car.impact = 5;
        assert.equal(trip.update(car, 0.02, event === 'red'), event ?? undefined);
        assert.equal(trip.update(car, 0.02, event === 'red'), undefined);
        car.x = trip.drop.x;
        assert.equal(trip.update(car, 0.85, false), 'paid');
        assert.equal(trip.bonus, event ? 0 : 4);
        assert.ok(trip.fare > 6 && !car.passenger);
        assert.equal(trip.target, null);
        assert.equal(trip.update(car, 1, false), undefined);
    }
});
