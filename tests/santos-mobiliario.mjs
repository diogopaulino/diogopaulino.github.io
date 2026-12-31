import './santos-three.mjs';
import assert from 'node:assert/strict';
import { test } from 'node:test';

const { Group, MeshBasicMaterial } = await import('three');
const { driver, driveCar } = await import('../labs/santos-orla-3d/src/direcao.js');
const { warpZ, sectorOf, LAND_Y } = await import('../labs/santos-orla-3d/src/config.js');
const { StaticBatch } = await import('../labs/santos-orla-3d/src/batch.js');
const { P } = await import('../labs/santos-orla-3d/src/props.js');
const { createSpace, SolidMap } = await import('../labs/santos-orla-3d/src/space.js');
const { furniture } = await import('../labs/santos-orla-3d/src/quebra.js');
const { Barracas } = await import('../labs/santos-orla-3d/src/lona.js');

function setup(broken) {
    const batch = Object.assign(Object.create(StaticBatch.prototype), { slices: new Map(), map: {}, material: new MeshBasicMaterial() });
    const bench = { x: 0, y: LAND_Y, z: -2.3 };
    const bin = { x: 4, y: LAND_Y, z: -2.3 };
    const props = { benches: [bench], bins: [bin] };
    batch.add([P.box(1.86, 0.05, 0.4, 0, 0.42, 0, 0x794428), P.box(1.86, 0.3, 0.04, 0, 0.66, -0.2, 0x735240)], props.benches, { removable: true });
    batch.add(P.cyl(0.24, 0.2, 0.66, 0, 0.56, 0, 0x2b6a48), props.bins, { removable: true });
    batch.add(P.box(0.35, 2.3, 0.33, 0, 1.15, 0, 0x333333), [{ x: 10, y: LAND_Y, z: -2.3 }]);
    const { root } = batch.build();
    const map = new SolidMap(-22);
    const fx = furniture(root, props, map, broken);
    for (const mesh of root.children) [...map.scan(mesh)];
    const space = createSpace(new Map([[sectorOf(0), { space: map }]]));
    const car = Object.assign(driver(-5, 1, 4.2, 1.8), { v: 13, onPath: true, cz: -2.3, z: warpZ(-5, -2.3), pullingOut: false });
    return { root, props, bench, bin, space, map, fx, car };
}

test('quebra só a peça atingida, solta destroços e respeita a parede adiante', () => {
    const { root, props, bench, bin, space, car, fx } = setup();
    assert.equal(root.children.length, 1);
    for (let i = 0; i < 30 && !bench.broken; i++) driveCar(car, 1 / 60, { forward: 1 }, [], space);
    assert.ok(car.v > 5 && car.v < 13 && car.damage > 0 && car.faultImpact > 5);
    assert.equal(props.benches.length, 0);
    assert.equal(space.solid(0, warpZ(0, bench.z), 0.1), false);
    const hidden = r => r.index.array.subarray(r.start, r.end).every(i => i === 0);
    assert.ok(hidden(bench.range) && !hidden(bin.range));
    fx.update(0, 1 / 60);
    const bits = root.getObjectByName('destroços');
    assert.ok(bits.visible && bits.count > 3 && bits.instanceMatrix.array.every(Number.isFinite));
    for (let i = 0; i < 120; i++) driveCar(car, 1 / 60, { forward: 1 }, [], space);
    assert.ok(bin.broken && hidden(bin.range));
    assert.ok(car.x > 6 && car.x < 8 && car.v === 0);
    for (let i = 0; i < 310; i++) fx.update(0, 1 / 30);
    assert.equal(bits.visible, false);
    fx.dispose();
});

test('a placa tomba inteira para o lado da batida, e a partida lembra que ela caiu', () => {
    const batch = Object.assign(Object.create(StaticBatch.prototype), { slices: new Map(), map: {}, material: new MeshBasicMaterial() });
    const sign = { x: 0, y: LAND_Y, z: -2.45, ry: 0 };
    const broken = new Set();
    batch.add(P.cyl(0.03, 0.03, 2.7, 0, 1.35, 0, 0x888888), [sign], { removable: true });
    const { root } = batch.build();
    const map = new SolidMap(-22);
    const fx = furniture(root, { benches: [], bins: [], signs: [sign] }, map, broken);
    const space = createSpace(new Map([[sectorOf(0), { space: map }]]));
    const z = warpZ(0, sign.z);
    assert.equal(space.breakAt(-0.1, z, 0.3, 3, 1), 0);
    assert.ok(space.solid(0, z, 0.1));
    assert.ok(space.breakAt(-0.1, z, 0.3, 12, -1) > 0);
    assert.equal(space.solid(0, z, 0.1), false);
    const down = root.getObjectByName('placa caída');
    assert.ok(down.geometry.attributes.position.count > 8);
    for (let i = 0; i < 240; i++) fx.update(0, 1 / 60);
    assert.ok(Math.abs(down.rotation.z - 1.53) < 0.01 && down.position.x < -0.3);
    assert.equal(broken.size, 1);
    broken.clear();
    fx.restore();
    assert.ok(space.solid(0, z, 0.1) && !root.getObjectByName('placa caída'));
    fx.dispose();
});

test('encostar devagar preserva o banco e uma quebra não apaga células de estrutura fixa', () => {
    const { map, bench, space, car } = setup();
    car.v = 2.7;
    for (let i = 0; i < 80; i++) driveCar(car, 1 / 60, {}, [], space);
    assert.ok(!bench.broken && car.v === 0 && car.x < -2.9);
    const z = warpZ(0, bench.z);
    space.night = true;
    assert.ok(space.solid(0, z, 0.14));
    map.fill({ x: 0.7, z, r: 0.1 });
    assert.ok(space.breakAt(0, z, 0.5, 11, 1));
    assert.ok(!space.breakAt(0, z, 0.5, 11, 1));
    assert.ok(space.solid(0.7, z, 0.14));
});

test('barracas de Maré respeitam a missão, carregamento de setores e proximidade', () => {
    const app = { missions: { id: null }, scene: new Group(), player: { x: -1260, blockers: [] } };
    const stalls = new Barracas(app);
    stalls.update();
    assert.equal(stalls.sites.length, 0);
    app.missions.id = 'mare';
    stalls.update();
    assert.equal(app.scene.children.length, 1);
    assert.equal(app.scene.children[0].position.z, warpZ(-1260, 81));
    app.player.blockers.length = 0;
    app.player.x = -1140;
    stalls.update();
    stalls.update();
    assert.equal(app.scene.children.length, 2);
    assert.equal(app.player.blockers.length, 10);
    app.missions.id = null;
    stalls.update();
    assert.equal(app.scene.children.length + app.player.blockers.length, 0);
});

test('saindo da pista com o volante esterçado o carro alcança bancos e para nos postes da ciclovia', () => {
    const { space, bench, map } = setup();
    const x = -8.7;
    const car = Object.assign(driver(x, 1, 4.5, 1.78), { pullingOut: false, v: 10 });
    assert.ok(!car.onPath);
    const keys = { forward: 1, strafe: 1 };
    for (let i = 0; i < 42 && !bench.broken; i++) driveCar(car, 0.025, keys, [], space);
    assert.ok(bench.broken && car.onPath);
    const pole = 27;
    map.fill({ x: pole, z: warpZ(pole, 6.8), r: 0.14 });
    for (let i = 0; i < 180 && car.v > 0; i++) driveCar(car, 0.025, keys, [], space);
    assert.ok(car.x > 23.5 && car.x < pole - 1.8);
    assert.equal(car.v, 0);
    assert.ok(car.damage > 0.3 && car.impact > 6);
});

test('o mesmo banco pode estar quebrado em uma partida e intacto na outra', () => {
    const broken = new Set();
    const { space, fx, bench, props } = setup(broken);
    const z = warpZ(0, bench.z);
    const r = bench.range;
    const data = () => r.index.array.slice(r.start, r.end);
    const before = data();
    space.breakAt(0, z, .2, 10, 1);
    assert.equal(broken.size, 1);
    const reload = setup(broken);
    assert.equal(reload.props.benches.length, 0);
    assert.equal(reload.space.solid(0, z, .1), false);
    const [id] = broken;
    broken.clear();
    fx.restore();
    assert.equal(space.solid(0, z, .1), true);
    assert.deepEqual(props.benches, [bench]);
    assert.deepEqual(data(), before);
    broken.add(id);
    fx.restore();
    assert.equal(props.benches.length, 0);
    assert.equal(space.solid(0, z, .1), false);
    assert.ok(data().every(i => i === 0));
    fx.dispose();
});
