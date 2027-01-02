import './santos-three.mjs';
import assert from 'node:assert/strict';
import { test } from 'node:test';

const { Vector3 } = await import('three');
const { Acao, Impact } = await import('../labs/santos-orla-3d/src/acao.js');
const { warpZ, worldGroundY } = await import('../labs/santos-orla-3d/src/config.js');

function scene() {
    const z = warpZ(0, 0);
    const y = worldGroundY(0, z);
    const origin = new Vector3(0, y + 1.3, z);
    const ahead = new Vector3(1, 0, 0);
    const player = { x: 0, y, z, look: Math.PI / 2, space: { solid: () => false } };
    const people = [], officers = [], cars = [], parked = [], blockers = [];
    const life = { forEachTarget(fn) { for (const o of people) fn(o, o.type); } };
    const traffic = { cars, forEachParked(fn) { parked.forEach(fn); } };
    const app = { player, world: { blockers: () => blockers, parts: { life, traffic } }, patrol: { state: { officers } } };
    const impact = new Impact(app);
    const person = (x, type = 'person') => ({ type, h: { height: 1.75, object: { position: new Vector3(x, y, z) } } });
    return { player, people, officers, cars, parked, blockers, person, impact, trace: () => impact.trace(origin, ahead, 18) };
}

test('a mira escolhe o volume mais próximo e respeita obstáculos e o chão', () => {
    const { player, people, blockers, person, trace } = scene();
    assert.equal(trace(), null);
    people.push(person(8), person(5, 'bike'));
    assert.equal(trace().type, 'bike');
    const wall = { x: 2, z: player.z, r: 0.2, h: 2.5 };
    blockers.push(wall);
    const hit = trace();
    assert.equal(hit.type, 'object');
    assert.ok(Math.abs(hit.point.x - 1.8) < .001);
    wall.h = .5;
    assert.equal(trace().type, 'bike');
    player.space.solid = x => x > 3 && x < 3.4;
    assert.equal(trace().type, 'object');
    assert.ok(Math.abs(hit.point.x - 1.8) < .001, 'um segundo disparo não altera o primeiro ponto');
});

test('a lateral do carro, a viatura e o agente têm impactos distintos', () => {
    const { people, cars, parked, officers, player, person, trace } = scene();
    people.push(person(10));
    const car = { x: 6, z: player.z, yaw: 0, len: 4.2, wid: 2, kind: 2 };
    parked.push(car);
    assert.equal(trace().type, 'car');
    assert.equal(trace().point.x, 5);
    cars.push({ ...parked.pop(), police: true, yaw: Math.PI / 2 });
    assert.equal(trace().type, 'police');
    assert.ok(Math.abs(trace().point.x - 3.9) < .001);
    cars[0].off = true;
    const officer = { ...person(3), ready: true };
    officers.push(officer);
    assert.equal(trace().type, 'officer');
    officer.fall = {};
    assert.equal(trace().type, 'person');
});

test('ao volante, J só dispara com arma sacada e fora de embarque, corrida ou serviço', () => {
    const car = { kind: 1 };
    const app = {
        state: 'playing', rig: { phase: 'walk' }, player: { vehicle: car }, driver: { car },
        patrol: { prison: {} }, race: {}, boarding: {}, missions: { foto: {}, tape: { el: {} } }
    };
    const kit = Object.assign(Object.create(Acao.prototype), { app, rounds: 4, armed: false, triggered: false });
    assert.equal(kit.available, true);
    kit.fire();
    assert.equal(kit.triggered, false);
    kit.armed = true;
    for (const [source, key, value] of [
        [car, 'kind', 3], [car, 'kind', 8], [car, 'boat', true], [car, 'crewless', true],
        [car, 'passenger', true], [app.driver, 'fare', {}], [app.driver, 'car', null],
        [app.boarding, 'active', true], [app.race, 'active', true], [app.missions, 'id', 'pesca'],
        [app, 'paused', true], [app.patrol.prison, 'active', true]
    ]) {
        const before = source[key];
        source[key] = value;
        assert.equal(kit.available, false, key);
        kit.fire();
        assert.equal(kit.triggered, false);
        source[key] = before;
    }
    kit.fire();
    assert.equal(kit.triggered, true);
});

test('atravessa a caixa vazia acima do capô e usa o contato exato no vidro do carro', () => {
    const { impact, people, cars, person, player, trace } = scene();
    people.push(person(10));
    cars.push({ x: 6, z: player.z, yaw: 0, len: 4.2, wid: 2, kind: 1 });
    const traffic = impact.app.world.parts.traffic;
    traffic.surface = () => null;
    assert.equal(trace().type, 'person');
    traffic.surface = () => ({ distance: 5.3, pane: 16 });
    const h = trace();
    assert.equal(h.point.x, 5.3);
    assert.equal(h.surface.pane, 16);
});

test('um soco só alcança quem está próximo, à frente e sem barreira', () => {
    const { player, people, person, impact } = scene();
    people.push(person(-.8), person(2.1));
    assert.equal(impact.close(), null);
    const near = person(1.25);
    people.push(near);
    assert.equal(impact.close().entity, near);
    player.space.solid = x => x > .4 && x < .9;
    assert.equal(impact.close(), null);
});

test('parede fina, haste de barraca e poste barram soco e disparo, sem esconder a pessoa ao lado', () => {
    const { player, people, blockers, person, trace, impact } = scene();
    const z = player.z;
    const behind = person(1.2), beside = person(1.1);
    beside.h.object.position.z += 1;
    people.push(beside, behind);
    const wall = { x0: .63, x1: .65, z0: z - .3, z1: z + .3, h: 2 };
    blockers.push(wall);
    assert.equal(trace().entity, wall);
    assert.equal(impact.close().entity, beside);
    people.shift();
    assert.equal(impact.close(), null);
    wall.h = .35;
    assert.equal(trace().entity, behind);
    assert.equal(impact.close().entity, behind);
    const post = { x: .73, z, r: .06 };
    player.blockers = [post];
    assert.equal(trace().entity, post);
    assert.equal(impact.close(), null);
    player.blockers.pop();
    blockers.push(post);
    assert.equal(trace().entity, post);
    assert.equal(impact.close(), null);
});

test('a quina da carroceria estacionada ou em movimento intercepta o ataque', () => {
    const { player, people, cars, parked, person, trace, impact } = scene();
    const z = player.z;
    const target = person(1.55);
    people.push(target);
    // Só a quina dianteira cruza o trecho livre entre os dois.
    const car = { yaw: Math.PI / 4, wid: 2, len: 4, x: .7 + Math.SQRT1_2, z: z + 3 * Math.SQRT1_2 - .14, kind: 0 };
    const rect = { x0: car.x - 2.13, x1: car.x + 2.13, z0: car.z - 2.13, z1: car.z + 2.13 };
    impact.app.world.parts.traffic.footprints = [rect];
    player.blockers = [rect, { x: -1, z, r: .1 }];
    parked.push(car);
    assert.equal(trace().entity, car);
    assert.ok(Math.abs(trace().point.x - .56) < .001);
    assert.equal(impact.close(), null);
    cars.push(parked.pop());
    car.police = true;
    assert.equal(trace().type, 'police');
    assert.equal(impact.close(), null);
    car.z += .2;
    assert.equal(trace().entity, target);
    assert.equal(impact.close().entity, target);
});

test('um poste continua sólido acima da grade do pedestre, até o topo', () => {
    const { impact, player, blockers } = scene();
    const pole = { x: 3, z: player.z, r: .14, h: 4.6 };
    blockers.push(pole);
    const origin = new Vector3(0, player.y + 3.3, pole.z);
    const ahead = new Vector3(1, 0, 0);
    assert.equal(impact.trace(origin, ahead, 6).entity, pole);
    origin.y += 2;
    assert.equal(impact.trace(origin, ahead, 6), null);
});

test('ver por cima da mureta não libera a linha de disparo a partir do corpo', () => {
    const { player, people, person, blockers, impact } = scene();
    const { y, z } = player;
    people.push(person(5));
    const wall = { x0: .6, x1: .7, z0: z - .5, z1: z + .5, h: 1.55 };
    blockers.push(wall);
    const eye = new Vector3(-1.8, y + 1.73, z);
    const target = impact.trace(eye, new Vector3(1, -.04, 0).normalize(), 8);
    assert.equal(target.type, 'person');
    const start = new Vector3(0, y + 1.42, z);
    const direction = target.point.clone().sub(start).normalize();
    assert.equal(impact.trace(start, direction, 8).entity, wall);
});

test('o golpe armado não troca de alvo nem atinge outra altura se a pessoa caiu ou levantou', () => {
    const { people, person, impact } = scene();
    const life = impact.app.world.parts.life;
    const mark = person(1.1), other = person(.75);
    life.spared = o => o.child;
    people.push(person(.6), mark);
    people[0].child = true;
    assert.equal(impact.close(life).entity, mark);
    people.unshift(other);
    assert.equal(impact.close(life, 1.4, mark, 'jab').entity, mark);
    mark.h.object.position.x = 2;
    assert.equal(impact.close(life, 1.4, mark, 'jab'), null);

    people.pop();
    mark.h.object.position.x = 1;
    mark.fall = { dx: 1, dz: 0 };
    life.forEachDown = fn => fn(mark, 'person');
    assert.equal(impact.close(life, 1.4, mark, 'jab'), null);
    assert.equal(impact.close(life, 1.2, mark, 'pisao'), null, 'o centro do tronco está a 1,30 m');
    mark.fall.dx = -1;
    assert.equal(impact.close(life, 1.2, mark, 'pisao').point.x, .7);
    mark.fall = null;
    people.push(mark);
    life.forEachDown = () => {};
    assert.equal(impact.close(life, 1.2, mark, 'pisao'), null);
});

test('o revide e o ataque conferem altura, barreiras móveis e postura no instante de contato', async () => {
    const { Luta } = await import('../labs/santos-orla-3d/src/luta.js');
    const { player, people, blockers, parked, person, impact } = scene();
    const foe = person(1.1), from = foe.h.object.position;
    people.push(foe);
    const fight = Object.assign(Object.create(Luta.prototype), { app: { player, actionKit: { cast: impact } } });
    const outgoing = kind => !!impact.close(null, 1.4, foe, kind);
    blockers.push({ x: .6, z: player.z, r: .06, h: .75 });
    assert.ok(outgoing('jab') && fight.contact(from, 'jab'));
    assert.ok(!outgoing('baixo') && !fight.contact(from, 'baixo'));
    blockers.length = 0;
    player.space.solid = x => x > .45 && x < .75;
    assert.ok(!outgoing('jab') && !fight.contact(from, 'jab'));
    player.space.solid = () => false;
    parked.push({ yaw: Math.PI / 4, wid: 2, len: 4, x: .5 + Math.SQRT1_2, z: player.z + 3 * Math.SQRT1_2 - .12, kind: 7 });
    assert.ok(!outgoing('jab') && !fight.contact(from, 'jab'));
    parked.length = 0;
    player.vehicle = {};
    assert.equal(fight.contact(from, 'jab'), false);
    player.vehicle = null;
    assert.equal(fight.contact(from, 'pisao'), false);
    player.down = {};
    assert.equal(fight.contact(from, 'pisao'), true);
    assert.equal(fight.contact(from, 'jab'), false);
});
