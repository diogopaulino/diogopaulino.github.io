import './santos-three.mjs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
const { Scene, PerspectiveCamera } = await import('three');
const { Clima, WeatherScene } = await import('../labs/santos-orla-3d/src/clima.js');

test('a pista demora para molhar e para secar, com tempo de simulação pausável', () => {
    const weather = new Clima('sol');
    weather.mode = 'chuva';
    for (let i = 0; i < 600; i++) weather.advance(1 / 30);
    assert.ok(weather.rain > .99 && weather.wet > .9);
    weather.mode = 'sol';
    for (let i = 0; i < 300; i++) weather.advance(1 / 30);
    assert.ok(weather.rain < .02 && weather.wet > .5);
    const d = weather.archive();
    weather.advance(0);
    assert.deepEqual(weather.archive(), d);
    const copy = new Clima();
    copy.restore(d);
    copy.restore({ ...d, rain: Infinity });
    assert.deepEqual(copy.archive(), d);
    for (let i = 0; i < 120; i++) copy.advance(.05, .96);
    assert.ok(copy.rain > .85 && copy.mode === 'sol');
});

test('a frente fria oscila entre aberturas e pancadas e reutiliza o lote', () => {
    const scene = new Scene(), camera = new PerspectiveCamera();
    const sky = { dome: { material: { uniforms: {}, fragmentShader: '' } } };
    const effect = new WeatherScene(scene, { id: 'low' }, sky);
    const climate = new Clima('frente');
    let max = 0;
    for (let i = 0; i < 6000; i++) {
        climate.advance(.05);
        effect.update(climate, camera, .4);
        max = Math.max(max, climate.rain);
        assert.ok(climate.wet >= 0 && climate.wet <= 1);
    }
    assert.equal(scene.children.length, 1);
    assert.ok(max > .98 && !scene.children[0].visible);
    assert.ok(effect.drops.geometry.drawRange.count <= 4800);
});

test('na garoa só parte dos pedestres abre o guarda-chuva e a decisão tem histerese', async () => {
    const { cover, umbrellas } = await import('../labs/santos-orla-3d/src/chuva-na-rua.js');
    const { Matrix4 } = await import('three');
    const first = { id: 3, pedestrian: 'via-3', caution: .92, lane: {}, opening: 0, yaw: .4, who: 3, scale: .98 };
    const second = { ...first, caution: .36 };
    for (let i = 0; i < 15; i++) {
        cover(first, .36, .05);
        cover(second, .36, .05);
    }
    assert.equal(first.opening, 1);
    assert.equal(second.opening, 0);
    cover(first, .22, .05);
    assert.equal(first.opening, 1);
    const root = new Scene(), batch = umbrellas(root, 4), hand = new Matrix4().makeTranslation(-22, 3, 1);
    batch.add(first, hand, 1);
    batch.finish();
    const mesh = root.children[0];
    assert.equal(mesh.count, 1);
    const matrix = new Matrix4();
    mesh.getMatrixAt(0, matrix);
    assert.deepEqual(matrix.elements.slice(12), hand.elements.slice(12));
    cover(second, 1, .05);
    assert.ok(second.opening > 0);
    first.fall = true;
    cover(first, 1, .05);
    assert.equal(first.opening, 0);
    batch.finish();
    assert.ok(!mesh.visible && mesh.count === 0);
    for (const patch of [{ dog: {} }, { threat: {} }, { alarm: {} }, { lane: { beach: true } }, { run: true }, { mate: { covered: true } }]) {
        const p = { ...second, ...patch };
        cover(p, 1, .05);
        assert.equal(p.opening, 0);
    }
});
