import './santos-three.mjs';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Input } from '../labs/santos-orla-3d/src/input.js';

test('virar não acelera o carro e soltar o analógico preserva o pedal', () => {
    const input = new Input();
    input.setTouchMove(1, 0);
    assert.equal(input.poll(true).forward, 0);
    assert.equal(input.strafe, 1);
    input.accelerating = true;
    assert.equal(input.poll(true).forward, 1);
    assert.equal(input.strafe, 1);
    input.setTouchMove(0, 0);
    assert.equal(input.poll(true).forward, 1);
    assert.equal(input.strafe, 0);
});

test('freio, ré e pedais opostos têm estados distintos e a pausa solta os dedos', () => {
    const input = new Input();
    input.braking = true;
    assert.equal(input.poll(true).forward, 0);
    assert.equal(input.jump, true);
    input.braking = false;
    input.reversing = true;
    assert.equal(input.poll(true).forward, -1);
    assert.equal(input.jump, false);
    input.accelerating = true;
    assert.equal(input.poll(true).forward, 0);
    assert.equal(input.jump, true);
    input.setTouchMove(-1, 0);
    input.clear();
    assert.equal(input.poll(true).forward, 0);
    assert.equal(input.strafe, 0);
    assert.equal(input.jump, false);
    input.setTouchMove(0, -1);
    assert.equal(input.poll().forward, 1);
});

const { Aim } = await import('../labs/santos-orla-3d/src/mira.js');
function hands() {
    const on = {};
    const target = () => ({ addEventListener: (type, fn) => { (on[type] ??= []).push(fn); }, classList: { add() {}, remove() {}, toggle() {} }, style: {} });
    const canvas = { ...target(), setPointerCapture() {} };
    globalThis.window = { innerWidth: 400, innerHeight: 800, addEventListener: (type, fn) => { (on[type] ??= []).push(fn); } };
    globalThis.document = { getElementById: target, addEventListener() {} };
    const input = new Input();
    const app = { canvas, input, state: 'playing', paused: false, rig: { phase: 'walk' }, player: {}, settings: { sens: 1 }, tapScene() {} };
    const aim = new Aim(app);
    const at = (id, x, y) => ({ pointerId: id, pointerType: 'touch', clientX: x, clientY: y, timeStamp: 1, button: 0, buttons: 1, type: 'pointermove' });
    const touches = (...list) => aim.check({ touches: list.map(([x, y]) => ({ clientX: x, clientY: y, target: canvas })) });
    return { aim, input, at, touches, app };
}

test('direcional não fica preso quando o navegador engole o fim do toque', () => {
    const { aim, input, at, touches } = hands();
    aim.down(at(1, 80, 600));
    aim.move(at(1, 130, 600));
    assert.ok(input.poll().strafe > 0.9);
    touches();
    assert.equal(input.poll().strafe, 0);
    assert.equal(aim.hands.size, 0);
});

test('um dedo que some com outro ainda olhando solta só o direcional', () => {
    const { aim, input, at, touches } = hands();
    aim.down(at(1, 80, 600));
    aim.move(at(1, 80, 548));
    aim.down(at(2, 320, 400));
    touches([80, 548], [320, 400]);
    assert.ok(input.poll().forward > 0.9);
    touches([322, 402]);
    assert.equal(input.poll().forward, 0);
    assert.deepEqual([...aim.hands.keys()], [2]);
});

test('dedo novo no direcional assume o lugar de um registro perdido', () => {
    const { aim, input, at } = hands();
    aim.down(at(1, 80, 600));
    aim.move(at(1, 130, 600));
    aim.down(at(7, 90, 610));
    aim.move(at(7, 90, 558));
    input.poll();
    assert.ok(input.forward > 0.9);
    assert.ok(Math.abs(input.strafe) < 0.01);
    aim.up({ ...at(7, 90, 558), type: 'pointerup' });
    assert.equal(input.poll().forward, 0);
});

test('janela que abre solta o passo, e o mesmo dedo volta a valer depois', () => {
    const { aim, input, at, app } = hands();
    aim.down(at(1, 80, 600));
    aim.move(at(1, 80, 548));
    app.paused = true;
    input.clear();
    assert.equal(input.poll().forward, 0);
    app.paused = false;
    aim.move(at(1, 80, 549));
    assert.ok(input.poll().forward > 0.9);
});
