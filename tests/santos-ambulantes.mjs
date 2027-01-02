import './santos-three.mjs';
import assert from 'node:assert/strict';
import { test } from 'node:test';

const { Matrix4, Object3D, Vector3 } = await import('three');
const { hitCart, hawkerShop, createHawkers } = await import('../labs/santos-orla-3d/src/ambulantes.js');
const { warpZ, worldGroundY } = await import('../labs/santos-orla-3d/src/config.js');

const x = -1350, z = warpZ(x, 134), y = worldGroundY(x, z);
const seller = (hawk = 'milho') => ({
    seen: true, hawk, yaw: 0, lx: x, lz: z - .95, talk: 1, greeting: 1,
    left: { x, y, z, yaw: 0, roll: 0 }
});
const car = { x, y, z: z - 2.27, len: 4, wid: 1.8, yaw: 0, vx: 0, vz: 12 };

test('o carrinho não tomba com raspão, afastamento, veículo distante ou manobra lenta', () => {
    const w = seller();
    for (const change of [
        { x: x + 1.18, z }, { x: x + 1.21, z: z - 2.02 }, { vz: -12 }, { z: z - 2.55 },
        { vz: 2 }, { y: y + 2 }, { boat: true }
    ]) assert.equal(hitCart(w, { ...car, ...change }, 1 / 60), false);
    assert.equal(hitCart(seller('mate'), car, 1 / 60), false);
    assert.equal(hitCart(w, car, 0), false);
    assert.equal(hawkerShop(w).menu, 'milho');
    assert.equal(w.greeting, 1);
});

test('a caixa atingida encerra o atendimento e emite um único impacto, inclusive em marcha à ré', () => {
    const events = [], space = { onHit: (...args) => events.push(args) };
    const w = seller('sorvete');
    const reverse = { ...car, z: z + 2.1, vz: -6 };
    assert.ok(hitCart(w, reverse, 1 / 60, space));
    assert.equal(hawkerShop(w), null);
    assert.equal(w.talk + w.greeting, 0);
    assert.equal(hitCart(w, reverse, 1 / 60, space), false);
    assert.deepEqual(events, [['carrinho', x, z, 6]]);
    assert.equal(w.left.hit.wheel, null);
    // Em um quadro longo a moto já passou da caixa. O contato ocorreu dentro do passo.
    assert.ok(hitCart(seller(), { ...car, len: 1.9, wid: .7, z: z + 1.4, vz: 50 }, .06));
});

function scene(t) {
    globalThis.document = { createElement: () => ({ getContext: () => ({ fillRect() {}, fillText() {} }) }) };
    t.after(() => { delete globalThis.document; });
    return createHawkers(true);
}

function gap(mesh, i) {
    const m = new Matrix4(), v = new Vector3();
    mesh.getMatrixAt(i, m);
    let low = Infinity;
    const points = mesh.geometry.attributes.position;
    for (let j = 0; j < points.count; j++) {
        v.fromBufferAttribute(points, j).applyMatrix4(m);
        low = Math.min(low, v.y - worldGroundY(v.x, v.z));
    }
    return low;
}

test('caixa, letreiros e rodas usam as mesmas instâncias e assentam sobre o terreno após o choque', t => {
    const carts = scene(t), meshes = [...carts.root.children];
    const w = seller();
    w.h = { object: new Object3D() };
    w.h.object.position.set(w.lx, y, w.lz);
    carts.begin();
    carts.hold(w);
    carts.end();
    const counts = meshes.map(m => m.count);
    const [box, front, back, wheels] = meshes.filter(m => m.visible);
    assert.equal(wheels.count, 2);
    assert.ok(hitCart(w, car, 1 / 60));
    for (let i = 0; i < 120; i++) {
        carts.begin();
        carts.left(w, 1 / 60);
        carts.end();
    }
    assert.equal(carts.root.children.length, meshes.length);
    assert.deepEqual(meshes.map(m => m.count), counts);
    const at = (m, i = 0) => {
        const mat = new Matrix4();
        m.getMatrixAt(i, mat);
        return mat;
    };
    const body = at(box);
    assert.deepEqual(at(front), body);
    assert.deepEqual(at(back), body);
    assert.ok(body.elements[5] < .4);
    assert.ok(Math.abs(gap(box, 0)) < .025);
    const distance = i => new Vector3().setFromMatrixPosition(at(wheels, i)).distanceTo(new Vector3().setFromMatrixPosition(body));
    const free = [0, 1].filter(i => distance(i) > 1);
    assert.equal(free.length, 1);
    assert.ok(Math.abs(gap(wheels, free[0])) < .02);
    carts.begin();
    carts.left(w, 1);
    assert.deepEqual(at(box), body);
});
