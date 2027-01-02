import './santos-three.mjs';
import assert from 'node:assert/strict';
import { test } from 'node:test';

const { Scene } = await import('three');
const { humanMaterial } = await import('../labs/shared/gfx/human.js');
const { Reforcos } = await import('../labs/santos-orla-3d/src/reforcos.js');
const { warpZ } = await import('../labs/santos-orla-3d/src/config.js');

function setup() {
    const z = warpZ(0, -8);
    const car = { x: 0, z, dir: 1, yaw: Math.PI / 2, v: 0, gen: 1 };
    const state = { x: 14, z: z + 2, dir: 1, level: 2, seen: true };
    const app = {
        scene: new Scene(), world: { sky: { night: 0 } },
        driver: { car: null, traffic: { patrols: [car] } },
        player: { x: state.x, z: state.z, space: { solid: () => false } },
        brawl: { baton() {}, flinch() {} }
    };
    const team = new Reforcos(app);
    const tick = (n = 1) => {
        for (let i = 0; i < n; i++) team.update(1 / 30, state);
    };
    return { team, car, app, state, tick };
}

test('desembarca com a viatura parada, contorna um bloqueio e volta à porta ao dispensar', () => {
    const { team, car, app, state, tick } = setup();
    app.player.space.solid = (x, z, r) => x > 5 - r && x < 7 + r && Math.abs(z - state.z) < 1.2 + r;
    car.v = 8;
    tick(30);
    assert.equal(team.officers.length, 0);
    car.v = 0;
    tick(8);
    const [o] = team.officers;
    assert.equal(o.ready, false);
    assert.equal(car.deployed, true);
    assert.ok(o.door.visible);
    for (let i = 0; i < 180; i++) {
        const { x, z } = o;
        tick();
        assert.ok(Math.hypot(o.x - x, o.z - z) <= 0.17);
        assert.ok(!app.player.space.solid(o.x, o.z, 0.28));
    }
    assert.ok(o.ready && !o.door.visible);
    assert.ok(Math.hypot(o.x - state.x, o.z - state.z) < 1.1);
    state.level = 0;
    tick();
    assert.equal(team.officers.length, 0);
    assert.ok(o.h.object.visible, 'a retirada é animada');
    tick(230);
    assert.equal(car.deployed, false);
    assert.equal(o.h.object.visible, false);
});

test('o agente continua visível sob os postes mesmo com o avatar oculto em primeira pessoa', () => {
    const { team, tick } = setup();
    const visitor = humanMaterial();
    visitor.colorWrite = visitor.depthWrite = false;
    try {
        tick();
        const m = team.officers[0].h.object.material;
        assert.notEqual(m, visitor);
        assert.ok(m.depthWrite && m.colorWrite && m.userData.lamps);
        assert.equal(visitor.colorWrite, false);
    } finally {
        visitor.colorWrite = visitor.depthWrite = true;
    }
});

test('o helicóptero vem do mar só na quinta estrela e busca no último ponto conhecido à noite', () => {
    const { team, app, state, tick } = setup();
    state.level = 4;
    tick(30);
    assert.equal(team.heli, null);
    state.level = 5;
    tick();
    const h = team.heli;
    const { x, z } = h;
    const spin = h.rotor.rotation.y;
    tick(160);
    assert.ok(h.ready && h.y > 22 && Math.hypot(h.x - x, h.z - z) > 55);
    assert.notEqual(h.rotor.rotation.y, spin);
    assert.ok(!h.beam.visible);
    state.seen = false;
    app.player.x = 170;
    app.world.sky.night = 1;
    tick(90);
    assert.ok(h.lights.visible && h.beam.visible && h.spot.visible);
    assert.ok(Math.abs(h.aimX - state.x) < 10);
    state.level = 2;
    tick();
    assert.equal(team.heli, null);
    assert.ok(h.root.visible);
    tick(360);
    assert.ok(!h.root.visible);
});

test('carro em movimento impede desembarque. A pé ou parado, no máximo quatro agentes', () => {
    const { team, app, state, tick, car } = setup();
    state.level = 5;
    for (let i = 1; i < 7; i++) app.driver.traffic.patrols.push({ ...car, x: state.x + i * 5 });
    app.driver.car = { ...state, v: 7, wid: 1.8, len: 4.36 };
    tick(90);
    assert.equal(team.officers.length, 0);
    app.driver.car.v = 0;
    tick(100);
    assert.equal(team.officers.length, 4);
    assert.ok(team.officers.every((o) => o.ready));
    app.driver.car.v = 13;
    tick();
    assert.equal(team.officers.length, 0);
    assert.ok(app.driver.traffic.patrols.every((p) => !p.deployed));
    team.reset();
    assert.equal(team.heli, null);
    assert.ok(team.pool.every((o) => !o.active && !o.h.object.visible));
});

test('agente no chão não observa nem captura até se levantar', () => {
    const { team, tick } = setup();
    tick(42);
    const [o] = team.officers;
    assert.equal(team.hit(o, 'officer', 0, -1, 8), true);
    assert.equal(team.hit(o, 'officer', 0, -1, 8), false);
    const { x, z } = o;
    tick(30);
    assert.equal(o.ready, false);
    assert.equal(o.x, x);
    assert.equal(o.z, z);
    assert.ok(o.h.bones.hips.position.y < 0.2);
    tick(120);
    assert.ok(o.ready && !o.fall);
});
