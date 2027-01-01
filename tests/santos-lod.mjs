import './santos-three.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';

const THREE = await import('three');
const { SAFE, detail, reach, simplify, split } = await import('../labs/santos-orla-3d/src/lod.js');

test('a malha de longe tem menos triângulos e usa só vértices que já existem', () => {
    const g = new THREE.SphereGeometry(0.3, 32, 24), lite = simplify(g, 0.12);
    assert.equal(lite.length % 3, 0);
    assert.ok(lite.length > 0 && lite.length < g.index.count * 0.5);
    assert.ok(Math.max(...lite) < g.attributes.position.count);
});

test('peças de cor diferente não se misturam', () => {
    const g = new THREE.PlaneGeometry(0.02, 0.02, 1, 1);
    g.setAttribute('color', new THREE.Float32BufferAttribute([1, 0, 0, 0, 1, 0, 0, 0, 1, 1, 1, 1], 3));
    assert.equal(simplify(g, 1).length, 6);
});

test('de perto a malha dividida desenha o modelo completo', () => {
    const g = new THREE.SphereGeometry(0.3, 16, 12), full = g.index.count, far = split(g, 0.12);
    assert.equal(g.drawRange.count, full);
    assert.equal(g.drawRange.start, far.index.count);
    assert.equal(far.attributes.position, g.attributes.position);
});

test('o regulador nunca tira detalhe do que está a até 14 m', () => {
    detail.k = 0.45;
    assert.equal(reach(24), SAFE);
    assert.equal(reach(100), 45);
    detail.k = 1;
    assert.equal(reach(24), 24);
});
