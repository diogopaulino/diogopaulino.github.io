import { test } from 'node:test';
import assert from 'node:assert/strict';
import { passedClose, passStreak } from '../labs/neon-rider/src/overtake.js';

function traffic() {
    const car = { z: 0, x: 0, l: 4, w: 1.8, passed: false, closest: Infinity };
    return (z, x, speed = 32, shield = 0) => passedClose(car, { x, z, w: 0.8, l: 2.1 }, speed, shield);
}

test('pontua uma única vez e só na saída, mesmo voltando à faixa', () => {
    const step = traffic();
    assert.equal(step(4, 1.9), false);
    assert.equal(step(0, 1.9), false);
    assert.equal(step(-4, 3), true);
    assert.equal(step(-5, 1.9), false);
});

test('fechar por trás, raspar, desistir, usar escudo ou passar devagar não rende bônus', () => {
    for (const steps of [
        [[0, 3]], [[1, 1.9], [0, 1]], [[1, 1.9], [5, 3]], [[0, 1.9, 32, 1]], [[0, 1.9, 21]]
    ]) {
        const step = traffic();
        for (const args of steps) step(...args);
        assert.equal(step(-5, 1.9), false);
    }
});

test('nitro por sequência respeita teto, intervalo e passagens simultâneas', () => {
    const run = { time: 1, lastPass: -Infinity, bestChain: 0 };
    assert.equal(passStreak(run, 1), 8);
    run.time += 3;
    assert.equal(passStreak(run, 3), 12 + 16 + 16);
    run.time += 3.01;
    assert.equal(passStreak(run, 1), 8);
    assert.equal(run.bestChain, 4);
});
