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
