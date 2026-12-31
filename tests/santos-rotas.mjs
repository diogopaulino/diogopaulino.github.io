import assert from 'node:assert/strict';
import { test } from 'node:test';
import { BEACH_BRIDGES, CROSSINGS, warpZ, shoreline } from '../labs/santos-orla-3d/src/config.js';
import { TRAVESSAS, streetPoint, streetAt } from '../labs/santos-orla-3d/src/travessas.js';
import { route, waypoint } from '../labs/santos-orla-3d/src/rotas.js';
import { Mapa } from '../labs/santos-orla-3d/src/mapa.js';
import { atSea } from '../labs/santos-orla-3d/src/navegacao.js';

const street = TRAVESSAS.find(s => s.name === 'Rua Marcílio Dias');
const point = (x, cz) => ({ x, z: warpZ(x, cz) });

test('o marcador conserva a precisão nas ruas abertas, inclusive entre vértices', () => {
    for (const s of TRAVESSAS) {
        const { x, z } = streetPoint(s, s.length * .72, .75);
        const goal = waypoint(x, z);
        assert.equal(goal.adjusted, false);
        assert.equal(goal.name, s.name);
        assert.equal(goal.x, x);
        assert.equal(goal.z, z);
        const far = waypoint(x, z - 110);
        assert.ok(far.adjusted);
        assert.ok(streetAt(far.x, far.z));
    }
});

test('a rota a pé cruza na faixa, depois acompanha o eixo da rua até o marcador', () => {
    const player = point(street.x + 310, 1);
    const target = streetPoint(street, 73);
    const path = route(player, target);
    assert.equal(path.turn.kind, 'cross');
    assert.ok(path.points.some(p => CROSSINGS.includes(p.x)));
    assert.ok(path.points.includes(street.points[5]));
    assert.ok(path.length > Math.hypot(player.x - target.x, player.z - target.z));
    assert.ok(Math.abs(path.points.at(-1).z - target.z) < .001);
    const local = route(streetPoint(street, 80), streetPoint(street, 25));
    assert.ok(Math.abs(local.length - 55) < .001);
    assert.ok(!local.points.includes(street.points[0]));
});

test('entrar pela direita, fazer o retorno e sair da transversal têm instruções distintas', () => {
    const goal = streetPoint(street, 70);
    const car = { dir: -1 };
    const player = { ...point(street.x + 150, -24), vehicle: car };
    const direct = route(player, goal);
    assert.equal(direct.turn.kind, 'right');
    assert.equal(direct.turn.label, street.name);
    assert.ok(direct.turn.at > 140 && direct.turn.at < 165);
    car.dir = 1;
    assert.equal(route(player, goal).turn.kind, 'return');
    car.dir = -1;
    Object.assign(player, point(street.x - 7, -24));
    assert.equal(route(player, goal).turn.kind, 'reverse');
    car.street = street;
    car.outbound = false;
    Object.assign(player, streetPoint(street, 55));
    const exit = point(street.x - 90, -24);
    assert.equal(route(player, exit).turn.kind, 'return');
    car.outbound = true;
    const outbound = route(player, exit);
    assert.equal(outbound.turn.kind, 'right');
    assert.ok(Math.abs(outbound.turn.at - 55) < .001);
});

test('o táxi indica ré depois do ponto e o ônibus termina uma rua estreita a pé', () => {
    const car = { dir: -1 };
    const player = { ...point(street.x + 50, -24), vehicle: car };
    const fare = { ...point(street.x + 71, -24), dir: -1 };
    assert.equal(route(player, fare).turn.kind, 'reverse');
    car.kind = 3;
    const path = route(player, streetPoint(street, 60));
    assert.equal(path.turn.kind, 'walk');
    assert.ok(path.foot > 0);
});

test('na areia o caminho usa a passarela e no bote o rumo é direto dentro da baía', () => {
    const b = BEACH_BRIDGES[2];
    const path = route(point(b.x - 40, 130), point(b.x + 40, 130));
    assert.equal(path.turn.label, 'Passarela');
    assert.equal(path.points[1].z, b.zr);
    const sea = point(-1000, shoreline(-1000) + 130);
    const goal = waypoint(sea.x, sea.z, true);
    assert.equal(goal.adjusted, false);
    assert.equal(goal.water, true);
    assert.equal(route(point(-1100, 0), goal).points.length, 2);
    assert.equal(route({ ...sea, vehicle: { boat: true } }, point(-600, 90)).points.length, 2);
    const beyond = waypoint(-4000, 2000, true);
    assert.equal(beyond.x, -1780);
    assert.equal(beyond.z, warpZ(-1780, shoreline(-1780) + 450));
});

test('no bote, tocar num ponto turístico em terra gera destino navegável e preserva a escolha de missões', () => {
    const spot = { ...point(-1300, 1), name: 'Orla' };
    const mission = { ...spot, id: 'taxi' };
    const player = { vehicle: { boat: true } };
    const map = {
        x: spot.x, z: spot.z, k: 1, canvas: { clientWidth: 360, clientHeight: 640 },
        options: { player, missions: [mission] },
        hits: [{ x: 180, y: 320, r: 14, point: spot }, { x: 230, y: 320, r: 22, point: mission }],
        select(p) { this.point = p; }
    };
    const pick = (x, exact) => Mapa.prototype.pick.call(map, x, 320, exact);
    pick(180);
    assert.ok(map.point.water && map.point.adjusted);
    assert.ok(atSea(map.point.x, map.point.z));
    pick(230);
    assert.equal(map.point, mission);
    pick(230, true);
    assert.ok(atSea(map.point.x, map.point.z));
    player.vehicle = null;
    pick(180);
    assert.equal(map.point, spot);
});
