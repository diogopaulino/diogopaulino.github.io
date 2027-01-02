import './santos-three.mjs';
import assert from 'node:assert/strict';
import { test } from 'node:test';

const base = '../labs/santos-orla-3d/src/';
const { Group, MeshBasicMaterial, Ray, Vector3 } = await import('three');
const { clubTent, familyTent } = await import(base + 'areia.js');
const { warpZ, groundY, sectorOf, SECTOR_ORIGIN, SECTOR } = await import(base + 'config.js');
const { P, quads, twoSided } = await import(base + 'props.js');
const { StaticBatch } = await import(base + 'batch.js');
const { DAY, SolidMap, createSpace } = await import(base + 'space.js');
const { furniture } = await import(base + 'quebra.js');
const { Barracas } = await import(base + 'lona.js');
const { validSave } = await import(base + 'partidas.js');
const { driver } = await import(base + 'direcao.js');
const { release, driveFree } = await import(base + 'livre.js');
const { indexSurface, shotSurface } = await import(base + 'superficies.js');

function setup({ club = false, x = -1300, cz = 155, ry = 0, broken = new Set(), damage = new Map() } = {}) {
    const batch = Object.assign(Object.create(StaticBatch.prototype), { slices: new Map(), map: {}, material: new MeshBasicMaterial() });
    const y = groundY(x, cz), z = warpZ(x, cz), b = { x, y, z, ry };
    const parts = club ? clubTent(P, quads, twoSided, 0, 10) : familyTent(P, quads, twoSided, 0);
    batch.add(parts, [b], { removable: true, real: true, day: !club });
    const tent = { x, y, z: cz, ry, len: club ? 10 : 0, day: !club, range: b.range };
    if (club) {
        batch.add(P.box(4.6, .52, .03, 0, 1.92, 5.03, 0xffffff), [b], { cast: false, real: true, removable: true });
        tent.banner = b.range;
    }
    const fixed = batch.build(), group = new Group();
    group.add(fixed.root);
    group.updateMatrixWorld();
    const i = sectorOf(x), map = new SolidMap(SECTOR_ORIGIN + i * SECTOR);
    const surfaces = fixed.root.children.filter(indexSurface);
    const props = { benches: [], bins: [], tents: club ? [tent] : [], gazebos: club ? [] : [tent] };
    const hits = [];
    const street = furniture(group, props, map, broken, damage, (...args) => hits.push(args));
    for (const mesh of surfaces) map.on(mesh.userData.day ? DAY : 1, () => [...map.scan(mesh)]);
    const sector = { space: map, street, group, surfaces, garden: { solids: [] } };
    const loaded = new Map([[i, sector]]);
    const space = createSpace(loaded);
    const world = { sectors: { loaded, around: () => [sector] } };
    const down = () => group.children.filter(m => m.userData.fallen);
    const actor = (bike, speed) => release(Object.assign(driver(x - 6, 1, bike ? 2.05 : 4.4, bike ? .73 : 1.78),
        { kind: bike ? 8 : 1, v: speed, yaw: Math.PI / 2, z: z + 1.45 }));
    const at = (u, v) => [x + u * Math.cos(ry) + v * Math.sin(ry), z + v * Math.cos(ry) - u * Math.sin(ry)];
    return { at, actor, world, map, space, group, fixed, street, tent, x, y, z, down, broken, damage, hits };
}

for (const [name, bike] of [['carro', false], ['moto', true]]) {
    test(name + ' derruba o apoio e perde velocidade no contato com o gazebo', () => {
        for (const hz of [30, 60, 120]) {
            const { actor, space, x, z, street, down, hits, tent } = setup();
            const c = actor(bike, 10);
            let impact = 0;
            for (let i = 0; i < hz; i++) {
                driveFree(c, 1 / hz, {}, [], space);
                street.update(i / hz, 1 / hz);
                impact = Math.max(impact, c.impact);
            }
            assert.ok(c.x > x && c.v > 0 && c.v < 10 && impact > 2);
            assert.ok(tent.roofDown && hits[0][0] === 'tenda');
            assert.ok(!space.solid(x - 1.45, z + 1.45, .15));
            assert.ok(space.solid(x + 1.45, z - 1.45, .15));
            assert.equal(down().length, 1);
            assert.ok(down()[0].geometry.attributes.position.array.every(Number.isFinite));
        }
    });
}

test('apoio inclinado na divisa, contato leve, noite, peça vizinha e restauração', () => {
    const { at, street, fixed, space, map, broken, damage, down, tent } = setup({ ry: .26, x: -1407.8 });
    const foot = at(-1.45, 1.45);
    const previous = tent.range.index.array.slice();
    assert.ok(space.solid(...foot, .1));
    assert.ok(!space.solid(...at(0, 0), .4));
    assert.equal(space.breakAt(...foot, .1, 2, 1), 0);
    space.night = true;
    assert.equal(space.breakAt(...foot, .1, 12, 1), 0);
    space.night = false;
    map.fill({ x: foot[0], z: foot[1], r: .09 });
    assert.ok(space.breakAt(...foot, .1, 7, 1));
    assert.ok(space.solid(...foot, .1));
    street.update(0, 2);
    street.setNight(1);
    assert.equal(down()[0].visible, false);
    street.setNight(0);
    assert.equal(down()[0].visible, true);
    broken.clear();
    damage.clear();
    street.restore();
    assert.equal(down().length, 0);
    assert.deepEqual(tent.range.index.array, previous);
    assert.ok(fixed.root.children.length > 0 && !tent.roofDown);
});

test('a parte rompida da tenda mantém os vãos vizinhos e coincide ao salvar e remontar o setor', () => {
    const { x, y, z, space, street, down, world, broken, damage } = setup({ club: true });
    const aim = new Ray(new Vector3(x - 3.8, y + 1, z + 5), new Vector3(1, 0, 0));
    assert.ok(shotSurface(world, aim, 2));
    assert.ok(space.breakAt(x - 2.758, z + 5, .13, 9, 1));
    street.update(0, .25);
    const mid = down()[0].geometry.attributes.position.array.slice();
    street.update(0, 1);
    assert.equal(shotSurface(world, aim, 2), null);
    assert.ok(space.solid(x + 2.758, z + 5, .15));
    assert.ok(!space.solid(x, z + 3, .3));
    const end = down().map(m => m.geometry.attributes.position.array);
    assert.equal(end.length, 2);
    assert.notDeepEqual(mid, end[0]);
    const save = JSON.parse(JSON.stringify({
        version: 1, at: Date.now(), x, z, yaw: 0, pitch: 0, day: 1, state: { cash: 0 }, task: {},
        broken: [...broken], damage: [...damage], visited: [], shown: [], used: []
    }));
    assert.ok(validSave(save, []));
    const reload = setup({ club: true, broken: new Set(save.broken), damage: new Map(save.damage) });
    assert.deepEqual(reload.down().map(m => m.geometry.attributes.position.array), end);
    assert.ok(!reload.space.solid(x - 2.758, z + 5, .15));
    assert.ok(space.breakAt(x - 1.2, z - 4.25, .1, 9, 1));
    assert.ok(space.breakAt(x + 1.35, z - 4.3, .1, 9, 1));
    street.update(0, 2);
    assert.ok(!space.solid(x - 1.2, z - 4.25, .1));
    broken.clear();
    damage.clear();
    street.restore();
    assert.ok(shotSurface(world, aim, 2));
});

test('barraca de Maré acompanha a missão e não deixa bloqueios fantasmas', () => {
    const { map, space, street, world, damage, broken } = setup();
    const app = { world, scene: new Group(), player: { x: -1260, blockers: [] }, missions: { id: 'mare' } };
    const stalls = new Barracas(app);
    const count = map.furniture.length;
    const z = warpZ(-1260, 81);
    for (let i = 0; i < 3; i++) {
        app.missions.id = 'mare';
        stalls.update();
        stalls.update();
        assert.equal(map.furniture.length, count + 5);
        assert.equal(app.player.blockers.length, 0);
        assert.ok(!space.solid(-1260, z - .65, .1));
        if (!i) assert.ok(space.breakAt(-1260, z + .6, .16, 7, 1));
        street.update(0, 2);
        assert.ok(stalls.sites[0].counterDown);
        assert.ok(!space.solid(-1260, z + .6, .1));
        assert.ok(space.solid(-1258.18, z + 1.34, .1));
        app.missions.id = null;
        stalls.update();
        assert.equal(map.furniture.length, count);
        assert.ok(!space.solid(-1258.18, z + 1.34, .1));
    }
    app.missions.id = 'mare';
    stalls.update();
    broken.clear(); damage.clear();
    street.restore();
    assert.ok(!stalls.sites[0].counterDown && space.solid(-1260, z + .6, .1));
    // Depois de reiniciar, o balcão volta a sustentar uma nova queda da lona.
    assert.ok(space.breakAt(-1258.18, z + 1.34, .1, 22, 1));
    street.update(0, 2);
    const pos = stalls.sites[0].mesh.geometry.attributes.position;
    const first = pos.array.slice();
    app.missions.id = null;
    stalls.update();
    app.missions.id = 'mare';
    stalls.update();
    assert.deepEqual(pos.array, first);
});

test('ponto de impacto e impulso distinguem uma moto de um automóvel', () => {
    for (const [kind, expected] of [[8, 1], [1, 2]]) {
        const { at, space, street, broken } = setup();
        const front = at(-1.45, 1.45);
        assert.ok(space.breakAt(...front, .14, 11, 1, 0, { kind }));
        assert.equal(broken.size, expected);
        assert.equal(space.solid(...at(1.45, 1.45), .14), kind === 8);
        street.update(0, 1);
        assert.ok(space.solid(...at(-1.45, -1.45), .14));
    }
});

test('a lona cedida se apoia no veículo e assenta na areia assim que ele sai', () => {
    const { space, at, actor, street, down, broken } = setup();
    const car = actor(false, 0);
    const foot = at(-1.45, 1.45);
    car.x = foot[0];
    car.z = foot[1];
    assert.ok(space.breakAt(...foot, .1, 22, 1, 0, car));
    assert.equal(broken.size, 4);
    street.update(0, 2);
    const pos = down()[0].geometry.attributes.position;
    const top = () => {
        let max = 0;
        for (let i = 0; i < pos.count; i++) max = Math.max(max, pos.getY(i));
        return max;
    };
    assert.ok(top() > 1.1);
    car.x += 14;
    street.update(0, .1);
    assert.ok(top() < .4);
});

test('os dois painéis laterais e o freezer cedem sem retirar os pés restantes', () => {
    const { at, space, street, down, tent, broken, damage, map } = setup({ club: true });
    const n = map.furniture.length;
    for (const [x, z] of [[2.8, -3], [-2.8, -3], [1.35, -4.3]]) {
        assert.ok(space.breakAt(...at(x, z), .1, 12, 1));
        assert.ok(!space.solid(...at(x, z), .12));
    }
    assert.ok(tent.freezerDown && tent.roofDown && !tent.counterDown);
    street.update(0, 1.5);
    const pos = down()[0].geometry.attributes.position;
    for (const span of tent.range.joints.filter(j => j.part.startsWith('painel'))) {
        for (let i = span.start; i < span.end; i++) assert.ok(pos.getY(i) < .3);
    }
    assert.ok(space.solid(...at(-1.2, -4.25), .1));
    assert.ok(space.solid(...at(-2.758, 5), .1));
    broken.clear();
    damage.clear();
    street.restore();
    assert.ok(!tent.freezerDown && !tent.roofDown);
    assert.equal(map.furniture.length, n);
});

test('a lona acompanha quem sai do vão sem ficar suspensa depois da fuga', () => {
    const { x, y, z, at, space, down, street, tent } = setup({ club: true });
    const person = { flee: {}, bench: { shelter: tent }, h: { object: { position: new Vector3(x - 2.77, y, z + 5) } }, scale: 1 };
    const ctx = { world: { parts: { life: { forEachTarget: fn => fn(person) } } } };
    space.breakAt(...at(-2.758, 5), .12, 9, 1);
    street.update(0, 1, ctx);
    const panel = down()[0].geometry.attributes.position;
    const corner = () => {
        let top = 0;
        for (let i = 0; i < panel.count; i++) {
            if (panel.getX(i) < -2.5 && panel.getZ(i) > 4.9) top = Math.max(top, panel.getY(i));
        }
        return top;
    };
    assert.ok(corner() > 1.8);
    person.h.object.position.z += 4;
    street.update(0, .1, ctx);
    assert.ok(corner() < .4);
});
