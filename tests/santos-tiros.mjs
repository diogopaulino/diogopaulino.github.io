import test from 'node:test';
import assert from 'node:assert/strict';
import './santos-three.mjs';
const { FRONT, REAR, crack, packFront, packRear, scars, seats, trace } = await import('../labs/santos-orla-3d/src/tiros.js');
const { carBody, carTop } = await import('../labs/santos-orla-3d/src/cars.js');

const body = { L: 4.5, W: 1.78, belt: 0.88, roof: 1.45, ground: 0.19 };
const top = (u) => carTop(1, u);
const car = (o) => ({ x: 0, z: 0, y: 0, yaw: 0, kind: 1, crew: 0.5, ...o });
const aim = (from, to) => {
    const d = to.map((v, i) => v - from[i]), n = Math.hypot(...d);
    return [{ x: from[0], y: from[1], z: from[2] }, { x: d[0] / n, y: d[1] / n, z: d[2] / n }];
};

test('pela janela do motorista a bala estoura o vidro e acerta quem dirige', () => {
    const c = car();
    const hit = trace(c, body, top, ...aim([4, 1.25, 0.2], [0.355, 1.1, 0.17]), 0);
    assert.equal(hit.pane, 4);
    assert.equal(hit.victim, 0);
    assert.equal(crack(c, hit, body), 'estoura');
    assert.equal(crack(c, hit, body), '');
});

test('o para-brisa fica no lugar e guarda os dois últimos furos', () => {
    const c = car();
    const hit = trace(c, body, top, ...aim([0.2, 1.4, 6], [0.355, 1.1, 0.17]), 0);
    assert.equal(hit.pane, FRONT);
    assert.equal(crack(c, hit, body), 'trinca');
    const one = c.holes;
    crack(c, hit, body);
    assert.ok(one > 0 && one < 256 && c.holes > 255 && c.holes < 65536);
});

test('por trás quebra o vidro traseiro; no capô e na porta não há vidro', () => {
    assert.equal(trace(car(), body, top, ...aim([0, 1.35, -6], [0, 1.2, 0]), 0).pane, REAR);
    assert.equal(trace(car(), body, top, ...aim([0, 2.2, 6], [0, 0.7, 1.7]), 0).pane, 0);
    const door = trace(car(), body, top, ...aim([4, 0.7, 0.17], [0.355, 0.75, 0.17]), 0);
    assert.equal(door.pane, 0);
    assert.equal(door.victim, 0);
});

test('o carro girado dá o mesmo resultado, e carro vazio não tem vítima', () => {
    const hit = trace(car({ yaw: Math.PI / 2, x: 100, z: -8 }), body, top, ...aim([100.17, 1.25, -12], [100.17, 1.1, -8.355]), 0);
    assert.equal(hit.pane, 4);
    assert.equal(hit.victim, 0);
    assert.equal(trace(car({ crew: 0 }), body, top, ...aim([4, 1.25, 0.2], [0.355, 1.1, 0.17]), 0).victim, -1);
});

test('piloto de moto: acerta o tronco, erra por cima e pela roda', () => {
    const moto = carBody('moto');
    const c = car({ kind: 8 });
    assert.equal(trace(c, moto, () => 1, ...aim([5, 1.3, -0.1], [0, 1.2, -0.1]), 0).victim, 0);
    assert.equal(trace(c, moto, () => 1, ...aim([5, 2.6, -0.1], [0, 2.4, -0.1]), 0).victim, -1);
    assert.equal(trace(c, moto, () => 1, ...aim([5, 0.3, 0.7], [0, 0.3, 0.7]), 0).victim, -1);
});

test('o pacote do shader sobrevive ao float de 32 bits', () => {
    for (const frontDent of [0, 0.5, 1]) for (const dead of [0, 1, 15]) {
        const c = { frontDent, rearDent: frontDent, panes: 63, holes: 65535, dead };
        const y = Math.fround(packFront(c, 7)), z = Math.fround(packRear(c));
        assert.equal(Math.floor(y + 0.004), 63 + 64 * 7 + 512 * dead);
        assert.equal(Math.floor(z + 0.004), 65535);
        assert.ok(Math.abs(y - Math.floor(y) - Math.min(0.97, frontDent)) < 0.01);
    }
});

test('as marcas acompanham o carro e os lugares não mudam', () => {
    const c = car({ crew: 0.31, panes: 4, holes: 9 });
    assert.equal(scars(c, {}).panes, 4);
    assert.equal(scars({}, { panes: 4 }).panes, 0);
    assert.equal(seats(c), seats({ ...c }));
    assert.equal(seats(car({ crew: 0 })), 0);
});

test('a lateral quebrada continua aberta no embarque, motos e conversível não têm janelas', async () => {
    const { crashGlass, doorGlass } = await import('../labs/santos-orla-3d/src/tiros.js');
    const c = car({ len: 4.5, wid: 1.78 });
    crashGlass(c, .9, .3, 5);
    assert.ok(doorGlass(c, 1));
    crashGlass(c, .9, .3, 8);
    assert.ok(!doorGlass(c, 1) && doorGlass(c, -1));
    for (const kind of [6, 8]) {
        const other = car({ kind, len: 4.5, wid: 1.78 });
        crashGlass(other, -.9, .3, 14);
        crashGlass(other, 0, -2, 14);
        assert.ok(!other.panes && !doorGlass(other, -1));
    }
});

test('o vidro traseiro de ônibus não é confundido com o para-brisa', () => {
    const bus = { L: 12.1, W: 2.52, roof: 3.08, ground: .34, belt: 1.36 };
    const hit = trace(car({ kind: 3 }), bus, u => carTop(3, u), ...aim([0, 2.3, -9], [0, 2.3, 0]));
    assert.equal(hit.pane, REAR);
});

test('um terceiro disparo preserva os dois mais recentes', () => {
    const c = car();
    const fire = x => crack(c, { pane: FRONT, at: [x, 1.16, .7] }, body);
    fire(-.52);
    const first = c.holes;
    fire(.05);
    const second = c.holes & 255;
    fire(.52);
    assert.equal(c.holes >> 8, second);
    assert.notEqual(c.holes & 255, first);
});
