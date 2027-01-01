import './santos-three.mjs';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { BIKE, CANALS, CITY_NORTH, LAND_Y, RAMP, WALK, ZONES, groundY, streetY, unwarpZ, warpZ } from '../labs/santos-orla-3d/src/config.js';
import { SolidMap } from '../labs/santos-orla-3d/src/space.js';
import { TRAVESSAS, streetAt, streetPoint } from '../labs/santos-orla-3d/src/travessas.js';
import { canalX, openSpans } from '../labs/santos-orla-3d/src/canais.js';
import { sideStreets } from '../labs/santos-orla-3d/src/ruas.js';

const { BUILDINGS, occupyCity, buildingFrame } = await import('../labs/santos-orla-3d/src/city.js');
const { Shell, streetFloor } = await import('../labs/santos-orla-3d/src/torres.js');
const { OrlaCamera } = await import('../labs/santos-orla-3d/src/camera.js');
const { Player } = await import('../labs/santos-orla-3d/src/player.js');

function sector(x) {
    const map = new SolidMap(x - 88);
    occupyCity(map);
    const shell = new Shell();
    for (const b of BUILDINGS) {
        if (!b.sideStreet || Math.abs(b.x - x) > 88) continue;
        buildingFrame(b, shell.m);
        streetFloor(shell, b);
    }
    if (shell.size) {
        const mesh = shell.build(null);
        assert.ok(Number.isFinite(mesh.geometry.boundingSphere.radius));
        for (const _ of map.scan(mesh));
        mesh.geometry.dispose();
    }
    return { solid: map.hit.bind(map) };
}

test('o mapa de ocupação preenche o interior do prédio e preserva o recuo de uma fachada côncava', () => {
    const map = new SolidMap(0, { width: 10, z0: -160, z1: -130 });
    map.polygon([1, -151, 8, -151, 8, -137, 6, -137, 6, -143, 3, -143, 3, -137, 1, -137]);
    assert.ok(map.hit(2, -140, WALK.radius));
    assert.ok(map.hit(5, -148, WALK.radius));
    assert.ok(!map.hit(4.5, -140, WALK.radius));
    assert.ok(map.hit(5.8, -140, WALK.radius));
});

test('árvores, canais e lotes são sólidos mesmo antes do detalhamento do setor', () => {
    const tree = sideStreets().trees.find(t => streetAt(t.x, t.z));
    assert.ok(sector(tree.x).solid(tree.x, tree.z, WALK.radius));
    for (const c of CANALS) {
        for (const [z0, z1] of openSpans(c)) {
            if (z1 < -120) continue;
            const z = Math.max(z0, z1 - 20), x = canalX(c, z);
            assert.ok(sector(x).solid(x, z, BIKE.radius), c.name);
        }
    }
    const building = BUILDINGS.find(b => !b.first && !b.osm && b.z < -75 && b.z > -110);
    assert.ok(sector(building.x).solid(building.x, building.z, WALK.radius));
});

test('o eixo de cada transversal é contínuo para pedestres e ciclistas', () => {
    assert.ok(TRAVESSAS.length > 20);
    for (const s of TRAVESSAS) {
        const space = sector(s.x);
        for (let d = 1; d < s.length - 1; d += 0.25) {
            const { x, z } = streetPoint(s, d);
            assert.equal(streetAt(x, z, BIKE.radius), s);
            assert.ok(!space.solid(x, z, BIKE.radius), s.name + ' aos ' + d + ' m');
        }
    }
});

test('a cota do corpo e a das rodas sobem juntas até o asfalto da quadra', () => {
    const edge = ZONES.cityWalk[0];
    for (const { x } of TRAVESSAS) {
        for (const z of [edge - 1, edge, edge + RAMP / 2, edge + RAMP, ZONES.roadN[0]]) {
            assert.equal(groundY(x, z), streetY(z));
        }
    }
    assert.ok(Math.abs(streetY(ZONES.roadN[0]) - LAND_Y + 0.14) < 1e-6);
    assert.equal(streetY(edge), LAND_Y - 0.012);
    assert.ok(Math.abs(streetY(edge + RAMP / 2) - LAND_Y + 0.076) < 1e-6);
});

test('a pé e de bike, entra pela boca da rua e segue bairro adentro, sem atravessar parede', () => {
    const s = TRAVESSAS.find(s => s.name === 'Rua Jorge Tibiriçá');
    const p = new Player(null);
    p.space = sector(s.x);
    for (const bike of [false, true]) {
        p.reset(s.x, s.z, streetPoint(s, 0).yaw);
        if (bike) p.toggleBike();
        assert.equal(p.riding, bike);
        for (let i = 0; i < 620; i++) {
            const d = Math.hypot(p.x - s.x, p.z - s.z);
            const dest = streetPoint(s, d + 4);
            p.look = Math.atan2(dest.x - p.x, dest.z - p.z);
            p.update(0.04, { forward: 1, strafe: 0, turn: 0, run: true });
        }
        assert.ok(p.z < s.points.at(-1).z, 'passa do fim da quadra');
        assert.ok(p.z > CITY_NORTH);
        assert.equal(p.space.solid(p.x, p.z, WALK.radius), false);
        // Recuo de prédio é terreno aberto; a parede atrás dele barra.
        const walls = [1, 3, 5].map(w => streetPoint(s, 30, -s.width / 2 - w));
        assert.ok(walls.some(w => p.blocked(w.x, unwarpZ(w.x, w.z), WALK.radius)));
    }
});

test('o braço da câmera passa pela abertura, mas retrai diante de parede física', () => {
    const s = TRAVESSAS.find(s => s.name === 'Rua Marcílio Dias');
    const { x, z } = streetPoint(s, 10);
    const probe = space => OrlaCamera.prototype._clearance.call(
        { blockers: [] }, x, 4.4, z, { x: 0, y: 0, z: -1 }, 5, [], space);
    assert.equal(probe(sector(s.x)), 5);
    const wall = probe({ solid: (a, b, r) => b - r <= z - 2 });
    assert.ok(wall > 1.7 && wall <= 2.1);
});
