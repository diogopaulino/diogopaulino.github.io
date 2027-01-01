import './santos-three.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';

const THREE = await import('three');
const { Corpos } = await import('../labs/santos-orla-3d/src/corpos.js');
const body = (x, who = x) => {
    const object = new THREE.Object3D();
    object.position.set(x, 2.6, 5);
    object.rotation.y = 1;
    return { who, kind: 'h1', place: 'rua', h: { object }, fall: { dead: true, age: 30, at: null } };
};
const make = (n) => new Corpos(Array.from({ length: n }, () => ({ h: { object: new THREE.Object3D() }, relic: null })), (s, r) => { s.h.object.position.set(r.x, 2.6, r.z); s.who = r.who; return true; });

test('o corpo sai da vaga, some de longe e volta ao mesmo lugar e pose', () => {
    const c = make(3), seen = [];
    c.keep(body(100));
    c.update(0.1, 110, 5, 130, (s) => seen.push(s));
    assert.equal(seen.length, 1);
    assert.deepEqual([seen[0].flee.x, seen[0].flee.y, seen[0].flee.yaw, seen[0].who], [100, 2.6, 1, 100]);
    c.update(0.1, 900, 5, 130, () => assert.fail('longe não desenha'));
    seen.length = 0;
    c.update(0.1, 90, 5, 130, (s) => seen.push(s));
    assert.equal(seen[0].flee.x, 100);
    assert.ok(seen[0].fall.dead);
});

test('com poucas vagas aparecem os mais próximos, e a memória tem teto', () => {
    const c = make(2);
    for (let i = 0; i < 60; i++) c.keep(body(i * 3));
    assert.equal(c.list.length, 40);
    const seen = [];
    c.update(0.1, 177, 5, 130, (s) => seen.push(s.relic.x));
    assert.deepEqual(seen.sort(), [174, 177]);
});

test('quem só desmaiou não entra na memória', () => {
    const c = make(1), p = body(1);
    p.fall.dead = false;
    c.keep(p);
    assert.equal(c.list.length, 0);
});
