import './santos-three.mjs';
import { test } from 'node:test';
import assert from 'node:assert/strict';

const base = '../labs/santos-orla-3d/src/';
const { driver } = await import(base + 'direcao.js');
const { besideCar, driveFree, overlap, release, slide, surfaceAt } = await import(base + 'livre.js');
const { ZONES, seaDepth, warpZ } = await import(base + 'config.js');

const car = (o = {}) => {
    const c = Object.assign(driver(0, 1, 4.5, 1.78), { kind: 1, yaw: Math.PI / 2, z: warpZ(0, -7) }, o);
    return release(c);
};
function run(c, seconds, input, obstacles = [], space = null) {
    let impact = 0;
    for (let i = 0; i < seconds * 60; i++) {
        driveFree(c, 1 / 60, input, obstacles, space);
        impact = Math.max(impact, c.impact);
    }
    return impact;
}

test('acelera, freia e vira para qualquer lado, sem ficar presa à faixa', () => {
    const c = car();
    run(c, 5, { forward: 1 });
    assert.ok(c.v > 14 && c.v < 28);
    run(c, 4, { forward: -1 });
    assert.ok(c.v < 0 && c.v >= -8);
    const t = car();
    run(t, 2, { forward: 0.6 });
    run(t, 2, { forward: 0.3, strafe: 1 });
    assert.ok(t.yaw < 0.8 && t.cz > ZONES.roadS[1]);
});

test('anda na areia com menos aderência e para antes do mar fundo', () => {
    const c = car({ z: warpZ(0, 80) });
    run(c, 10, { forward: 1 });
    assert.equal(c.surface.id, 'areia');
    assert.ok(c.v > 8);
    assert.ok(surfaceAt(0, 80).mu < surfaceAt(0, -7).mu);
    const sea = car({ z: warpZ(0, 170), yaw: 0 });
    run(sea, 14, { forward: 1 });
    assert.ok(seaDepth(sea.cz, sea.x) <= 0.5);
});

test('parede e poste seguram o carro; de quina, ele gira', () => {
    const wall = { solid: (x, z, r) => x + r > 20 };
    const c = car({ v: 16 });
    const impact = run(c, 2, {}, [], wall);
    assert.ok(impact > 10 && c.frontDent > 0);
    assert.ok(c.x + c.len / 2 < 20.1);
    const z0 = warpZ(0, -7) + 0.7;
    const post = { solid: (x, z, r) => Math.hypot(x - 18, z - z0) < r + 0.15 };
    const p = car({ v: 14 });
    run(p, 2, {}, [], post);
    assert.ok(Math.abs(p.yaw - Math.PI / 2) > 0.05);
    assert.ok(p.v < 7);
});

test('móvel leve quebra na batida e também cede quando o carro empurra devagar', () => {
    const make = () => {
        const s = { broken: false, solid: (x, z, r) => !s.broken && Math.hypot(x - 6, z - warpZ(0, -7)) < r + 0.1 };
        s.breakAt = (x, z, r, speed) => (!s.broken && speed >= 1.5 && s.solid(x, z, r) ? (s.broken = true, 1.5) : 0);
        return s;
    };
    const fast = make();
    run(car({ v: 12 }), 1, { forward: 1 }, [], fast);
    assert.ok(fast.broken);
    const slow = make();
    const c = car({ x: 6 - 4.5 / 2 - 0.15 });
    run(c, 3, { forward: 1 }, [], slow);
    assert.ok(slow.broken && c.x > 6);
});

test('batida entre carros passa o embalo adiante e não deixa um dentro do outro', () => {
    const o = car({ x: 20, loose: null });
    o.onStrike = (q) => { q.loose ??= { vx: 0, vz: 0, w: 0, age: 0 }; return q; };
    const c = car({ v: 16 });
    run(c, 1.4, {}, [o]);
    assert.ok(o.loose.vx > 3 && c.v < 11);
    assert.ok(!(overlap(c, o)?.depth > 0.05));
    for (let i = 0; i < 600 && slide(o, 1 / 60, null); i++);
    assert.ok(o.x > 21 && c.damage > 0 && o.damage > 0);
});

test('acelerar contra um carro largado não sobe o velocímetro de nenhum dos dois', () => {
    const o = car({ x: 4.6, loose: null, wreck: true });
    const c = car();
    run(c, 8, { forward: 1 }, [o]);
    assert.ok(Math.abs(c.v) < 0.5, 'v ' + c.v);
    assert.equal(o.v, 0);
    assert.ok(c.x < 1);
});

test('atropela quem está no caminho, mas freia antes de uma criança', () => {
    const z = warpZ(0, -7);
    const hits = [];
    const person = (x, spared) => ({ x, z, type: 'person', spared, actor: {}, owner: { hit: (...a) => (hits.push(a), true) } });
    run(car({ v: 12 }), 2, {}, [person(12, false)]);
    assert.equal(hits.length, 1);
    const c = car({ v: 9 });
    run(c, 3, {}, [person(14, true)]);
    assert.equal(hits.length, 1);
    assert.ok(c.x + c.len / 2 <= 14.4);
});

test('desce em qualquer lugar pelo lado que tiver espaço', () => {
    const c = car({ z: warpZ(0, 90), yaw: 0.7 });
    const free = besideCar(c, null);
    assert.ok(free && free.side === 1);
    const tight = { solid: (x, z, r) => (x - c.x) * Math.cos(c.yaw) - (z - c.z) * Math.sin(c.yaw) > 1 - r };
    assert.equal(besideCar(c, tight).side, -1);
});
