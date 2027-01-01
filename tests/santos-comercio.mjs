import './santos-three.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';

const { MENUS } = await import('../labs/santos-orla-3d/src/cardapio.js');
const { Comida } = await import('../labs/santos-orla-3d/src/comida.js');
const { kioskMenu } = await import('../labs/santos-orla-3d/src/comercio.js');

test('todo item do cardápio tem preço inteiro, energia e um modelo válido para a mão', () => {
    const food = new Comida({ scene: { add() {} } });
    for (const [id, menu] of Object.entries(MENUS)) {
        assert.ok(menu.items.length >= 3, id);
        for (const it of menu.items) {
            assert.ok(Number.isInteger(it.price) && it.price > 0 && it.price < 100, it.name);
            assert.ok(it.energy > 0 && it.energy <= 1, it.name);
            const { geometry } = food.model(it.use, it.name), size = geometry.boundingBox;
            assert.ok(geometry.attributes.position.array.every(Number.isFinite), it.name);
            for (const k of ['x', 'y', 'z']) assert.ok(size.max[k] - size.min[k] < 0.3, `${it.name}: ${k}`);
        }
    }
});

test('o nome do quiosque decide o cardápio', () => {
    assert.equal(kioskMenu('D’boa'), 'cocos');
    assert.equal(kioskMenu('Coco Itabaiana'), 'cocos');
    assert.equal(kioskMenu('Quiosque do Pastel'), 'pastel');
    assert.equal(kioskMenu('Paladar Lanches'), 'quiosque');
});

test('comer devolve vida aos poucos e larga tudo ao sacar a arma', () => {
    let healed = 0;
    const app = { scene: { add() {} }, settings: {}, rig: { phase: 'walk' }, audio: {}, ui: { toast() {} }, actionKit: { armed: false }, brawl: { heal: (n) => { healed += n; } }, player: {} };
    const food = new Comida(app);
    food.hold = () => {};
    food.start({ name: 'Pastel de queijo', use: 'pastel', energy: 0.45, power: 2 });
    for (let t = 0; t < 3; t += 0.05) food.update(0.05);
    assert.ok(healed > 0 && healed < 0.45 * 70);
    for (let t = 0; t < 14; t += 0.05) food.update(0.05);
    assert.equal(food.item, null);
    assert.ok(Math.abs(healed - 0.45 * 70) < 0.01);
    assert.equal(app.settings.fed, 2);
    food.start({ name: 'Água de coco', use: 'coco', energy: 0.3 });
    app.actionKit.armed = true;
    food.update(0.05);
    assert.equal(food.item, null);
});
