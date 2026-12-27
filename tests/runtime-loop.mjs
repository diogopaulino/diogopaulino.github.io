// Um laço duplicado dobra a velocidade do jogo. Execute: node --test tests/runtime-loop.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const source = await readFile(new URL('../labs/shared.js', import.meta.url), 'utf8');

function load() {
    const frames = new Map();
    let serial = 0;
    const document = Object.assign(new EventTarget(), {
        documentElement: { getAttribute: () => null, setAttribute() {} },
        readyState: 'loading',
        hidden: false,
        getElementById: () => null
    });
    const window = new EventTarget();
    new Function('window', 'document', 'localStorage', 'HTMLCanvasElement', 'requestAnimationFrame', 'cancelAnimationFrame', source)(
        window, document, { getItem: () => null, setItem() {} }, class { getContext() {} },
        callback => { frames.set(++serial, callback); return serial; }, id => frames.delete(id));
    let now = 0;
    return {
        window,
        show(visible) {
            document.hidden = !visible;
            document.dispatchEvent(new Event('visibilitychange'));
        },
        step() {
            const due = [...frames.values()];
            frames.clear();
            now += 16;
            for (const callback of due) callback(now);
            return due.length;
        }
    };
}

test('retomar pelo lab e pela aba visível mantém um único laço', () => {
    const { window, show, step } = load();
    let loop;
    window.LabVisibility.onChange(hidden => (hidden ? loop.stop() : loop.start()));
    loop = window.LabRuntime.createLoop(() => {});
    loop.start();
    show(false);
    assert.equal(step(), 0);
    show(true);
    for (let i = 0; i < 3; i++) assert.equal(step(), 1);
    loop.stop();
    assert.equal(step(), 0);
});

test('reiniciar dentro do quadro mantém um único laço', () => {
    const { window, step } = load();
    let restarts = 2;
    const loop = window.LabRuntime.createLoop(() => {
        if (!restarts--) return;
        loop.stop();
        loop.start();
    });
    loop.start();
    for (let i = 0; i < 5; i++) assert.equal(step(), 1);
});
